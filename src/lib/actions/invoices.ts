"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertUser, ADMIN, STAFF } from "@/lib/auth";
import { createClient, type SupabaseServer } from "@/lib/supabase/server";
import { friendlyError, type ActionState } from "@/lib/action-state";
import { loadInvoiceForPdf } from "@/lib/pdf/data";
import { loadPdfCompany } from "@/lib/pdf/shared";
import { renderInvoicePdf } from "@/lib/pdf/invoice-pdf";
import { invoiceEmail } from "@/lib/email/templates";
import { loadEmailBrand, sendLoggedEmail } from "@/lib/email/send";
import { rateLimit } from "@/lib/rate-limit";
import { getAccountingProvider } from "@/lib/accounting";
import { first } from "@/lib/utils";

const lineSchema = z.object({
  id: z.uuid().nullable().optional(),
  line_type: z.enum(["equipment", "labour", "transport", "additional", "other"]),
  description: z.string().trim().min(1, "Every line needs a description").max(500),
  quantity: z.coerce.number().min(0).max(1_000_000),
  unit: z.string().trim().max(20).nullable().optional(),
  unit_price: z.coerce.number().min(0).max(100_000_000),
});

const draftSchema = z.object({
  description: z.string().trim().max(2000),
  notes: z.string().trim().max(2000),
  internal_notes: z.string().trim().max(2000),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a due date"),
  vat_rate: z.coerce.number().min(0).max(100),
  purchase_order_number: z.string().trim().max(60),
  billing_address: z.string().trim().max(500),
  lines: z.array(lineSchema).min(1, "Add at least one line").max(100),
});

function revalidate(id: string) {
  revalidatePath(`/invoices/${id}`);
  revalidatePath("/invoices");
  revalidatePath("/dashboard");
}

export async function saveInvoiceDraft(invoiceId: string, payload: z.input<typeof draftSchema>): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const id = z.uuid().parse(invoiceId);
    const parsed = draftSchema.safeParse(payload);
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the invoice" };
    const v = parsed.data;
    const supabase = await createClient();
    const { data: inv } = await supabase.from("invoices").select("status").eq("id", id).single();
    if (!inv || !["draft", "awaiting_approval"].includes(inv.status)) return { error: "Only draft invoices can be edited." };

    const { error } = await supabase
      .from("invoices")
      .update({
        description: v.description || null,
        notes: v.notes || null,
        internal_notes: v.internal_notes || null,
        due_date: v.due_date,
        vat_rate: v.vat_rate,
        purchase_order_number: v.purchase_order_number || null,
        billing_address: v.billing_address || null,
      })
      .eq("id", id);
    if (error) return { error: friendlyError(error) };

    const { data: existing } = await supabase.from("invoice_items").select("id").eq("invoice_id", id);
    const keep = new Set(v.lines.map((l) => l.id).filter(Boolean));
    const remove = (existing ?? []).filter((x) => !keep.has(x.id)).map((x) => x.id);
    if (remove.length) {
      const { error: e1 } = await supabase.from("invoice_items").delete().in("id", remove);
      if (e1) return { error: friendlyError(e1) };
    }
    for (const [i, l] of v.lines.entries()) {
      const row = { line_type: l.line_type, description: l.description, quantity: l.quantity, unit: l.unit || null, unit_price: l.unit_price, sort_order: i + 1 };
      const { error: e2 } = l.id
        ? await supabase.from("invoice_items").update(row).eq("id", l.id).eq("invoice_id", id)
        : await supabase.from("invoice_items").insert({ ...row, invoice_id: id });
      if (e2) return { error: friendlyError(e2) };
    }
    revalidate(id);
    return { ok: true, message: "Invoice draft saved" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

async function rpc(fn: (s: SupabaseServer) => PromiseLike<{ error: unknown }>, id: string, message: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await fn(supabase);
  if (error) return { error: friendlyError(error) };
  revalidate(id);
  return { ok: true, message };
}

export async function submitForApproval(invoiceId: string): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const id = z.uuid().parse(invoiceId);
    return rpc((s) => s.rpc("submit_invoice_for_approval", { p_invoice_id: id }), id, "Sent to management for approval");
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function approveInvoice(invoiceId: string): Promise<ActionState> {
  try {
    const user = await assertUser(ADMIN);
    const id = z.uuid().parse(invoiceId);
    const supabase = await createClient();
    const { data: number, error } = await supabase.rpc("approve_invoice", { p_invoice_id: id });
    if (error) return { error: friendlyError(error) };
    revalidate(id);
    const { data: s } = await supabase.from("company_settings").select("allow_financial_emails, auto_send_invoice_on_approval").eq("id", 1).single();
    if (s?.allow_financial_emails && s.auto_send_invoice_on_approval) {
      const sent = await emailInvoiceInternal(supabase, user.id, id, false);
      return sent.error ? { ok: true, message: `Approved as ${number}, but auto-send failed: ${sent.error}` } : { ok: true, message: `Approved as ${number} and emailed to the customer` };
    }
    return { ok: true, message: `Invoice approved as ${number}` };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function markInvoiceSent(invoiceId: string): Promise<ActionState> {
  try {
    await assertUser(ADMIN);
    const id = z.uuid().parse(invoiceId);
    return rpc((s) => s.rpc("mark_invoice_sent", { p_invoice_id: id }), id, "Marked as sent");
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function cancelInvoice(invoiceId: string, reason?: string): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const id = z.uuid().parse(invoiceId);
    return rpc((s) => s.rpc("cancel_invoice", { p_invoice_id: id, p_reason: (reason ?? "").slice(0, 500) }), id, "Invoice cancelled — the job can be re-invoiced");
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function recordPayment(invoiceId: string, amountPaid: number, paidAt: string): Promise<ActionState> {
  try {
    await assertUser(ADMIN);
    const id = z.uuid().parse(invoiceId);
    const amount = z.coerce.number().min(0).max(100_000_000).parse(amountPaid);
    const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(paidAt);
    return rpc((s) => s.rpc("record_invoice_payment", { p_invoice_id: id, p_amount_paid: amount, p_paid_at: date }), id, "Payment recorded");
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

async function emailInvoiceInternal(supabase: SupabaseServer, userId: string, id: string, reminder: boolean): Promise<{ error?: string; message?: string }> {
  const { data: inv } = await supabase.from("invoices").select("id, invoice_number, status, billing_email, contact_person, total, amount_paid, due_date, purchase_order_number, jobs(job_number), customers(email)").eq("id", id).single();
  if (!inv?.invoice_number) return { error: "Approve the invoice before emailing it." };
  if (inv.status === "cancelled") return { error: "Cancelled invoices cannot be emailed." };
  const to = inv.billing_email || first(inv.customers)?.email;
  if (!to) return { error: "No billing email for this customer." };
  const [brand, co, pdfData] = await Promise.all([loadEmailBrand(supabase), loadPdfCompany(supabase), loadInvoiceForPdf(supabase, id)]);
  const pdf = await renderInvoicePdf(co, pdfData!);
  const { subject, html } = invoiceEmail(brand, {
    contactName: inv.contact_person,
    invoiceNumber: inv.invoice_number,
    jobNumber: first(inv.jobs)?.job_number ?? "",
    total: Number(inv.total),
    dueDate: inv.due_date,
    po: inv.purchase_order_number,
    reminder,
    balance: Number(inv.total) - Number(inv.amount_paid),
  });
  const res = await sendLoggedEmail(supabase, userId, {
    type: reminder ? "invoice_reminder" : "invoice",
    to,
    subject,
    html,
    fromName: brand.fromName,
    replyTo: brand.replyTo,
    entityType: "invoice",
    entityId: id,
    attachments: [{ filename: `${inv.invoice_number}.pdf`, content: pdf }],
  });
  if (!res.ok) return { error: res.error ?? "Email failed" };
  if (!reminder && inv.status === "approved") await supabase.rpc("mark_invoice_sent", { p_invoice_id: id });
  await supabase.rpc("log_activity", {
    p_entity_type: "invoice", p_entity_id: id, p_entity_label: inv.invoice_number, p_action: "emailed",
    p_summary: `${reminder ? "Payment reminder" : "Invoice"} ${inv.invoice_number} emailed to ${to}${res.status === "simulated" ? " (simulated)" : ""}`,
  });
  return { message: res.status === "simulated" ? `Simulated send to ${to} — configure RESEND_API_KEY to send for real` : `Emailed to ${to}` };
}

export async function emailInvoice(invoiceId: string, reminder = false): Promise<ActionState> {
  try {
    const user = await assertUser(ADMIN);
    if (!rateLimit(`email:${user.id}`, 30, 60 * 60_000).ok) return { error: "Email limit reached. Try again later." };
    const id = z.uuid().parse(invoiceId);
    const supabase = await createClient();
    const res = await emailInvoiceInternal(supabase, user.id, id, reminder);
    revalidate(id);
    return res.error ? { error: res.error } : { ok: true, message: res.message };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

/** Imports payment status from an accounting export (CSV). */
export async function importPayments(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertUser(ADMIN);
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file." };
    if (file.size > 2 * 1048576) return { error: "File too large (max 2 MB)." };
    let updates;
    try {
      updates = getAccountingProvider().parsePaymentImport(await file.text());
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Could not read the file." };
    }
    const supabase = await createClient();
    const { data: invoices } = await supabase.from("invoices").select("id, invoice_number, amount_paid").in("invoice_number", updates.map((u) => u.invoiceNumber));
    const byNumber = new Map((invoices ?? []).map((i) => [i.invoice_number, i]));
    let updated = 0;
    const problems: string[] = [];
    for (const u of updates) {
      const inv = byNumber.get(u.invoiceNumber);
      if (!inv) {
        problems.push(`${u.invoiceNumber}: not found`);
        continue;
      }
      if (Number(inv.amount_paid) === u.amountPaid) continue;
      const { error } = await supabase.rpc("record_invoice_payment", { p_invoice_id: inv.id, p_amount_paid: u.amountPaid, p_paid_at: u.paidAt ?? new Date().toISOString().slice(0, 10) });
      if (error) problems.push(`${u.invoiceNumber}: ${friendlyError(error)}`);
      else updated++;
    }
    revalidatePath("/invoices");
    return {
      ok: true,
      message: `${updated} invoice${updated === 1 ? "" : "s"} updated from ${updates.length} rows.${problems.length ? ` Skipped: ${problems.slice(0, 5).join("; ")}${problems.length > 5 ? "…" : ""}` : ""}`,
    };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}
