"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, validationError, type ActionState } from "@/lib/action-state";
import { isRedirectError } from "@/lib/redirect";
import { RATE_TYPES, type RateType } from "@/lib/constants";
import { formToObject, zDate, zMoney, zOptUuid, zText, zTime, zUuid } from "@/lib/validation";
import { loadJobBilling } from "@/lib/billing/load";
import { calculateInvoice } from "@/lib/billing/calculate";
import { checkJobForInvoicing } from "@/lib/billing/checks";
import { suggestInvoiceDescription } from "@/lib/ai/invoice-description";
import { jobConfirmationEmail } from "@/lib/email/templates";
import { loadEmailBrand, sendLoggedEmail } from "@/lib/email/send";
import { rateLimit } from "@/lib/rate-limit";
import { first } from "@/lib/utils";

const equipmentItem = z.object({
  id: z.uuid().optional().nullable(),
  equipment_id: z.uuid("Select equipment for every row"),
  operator_id: z.uuid().nullable().optional(),
  rate_type: z.enum(RATE_TYPES as [RateType, ...RateType[]]),
  rate: z.coerce.number().min(0, "Rate cannot be negative").max(10_000_000),
  minimum_hours: z.coerce.number().min(0).max(24).default(0),
});

const jobSchema = z
  .object({
    id: zOptUuid(),
    customer_id: zUuid("Customer"),
    site_id: zOptUuid(),
    site_name: zText(200),
    site_address: zText(500),
    contact_person: zText(120),
    contact_phone: zText(40),
    operator_id: zOptUuid(),
    hire_type: z.enum(["wet", "dry", "transport"]),
    description: zText(1000),
    start_date: zDate("Start date"),
    start_time: zTime("Start time"),
    expected_end_date: zDate("Expected end date"),
    transport_charge: zMoney("Transport charge"),
    transport_description: zText(200),
    labour_charge: zMoney("Labour charge"),
    labour_description: zText(200),
    other_charges: zMoney("Other charges"),
    other_charges_description: zText(200),
    purchase_order_number: zText(60),
    customer_reference: zText(60),
    internal_notes: zText(4000),
    customer_notes: zText(2000),
    intent: z.enum(["draft", "schedule", "save"]).default("save"),
    equipment_json: z.string().max(20000),
  })
  .refine((v) => !v.start_date || !v.expected_end_date || v.expected_end_date >= v.start_date, {
    message: "Expected end date cannot be before the start date",
    path: ["expected_end_date"],
  });

export async function saveJob(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await assertUser(STAFF);
    const parsed = jobSchema.safeParse(formToObject(formData));
    if (!parsed.success) return validationError(parsed.error);
    const { id, intent, equipment_json, ...values } = parsed.data;

    let items: z.infer<typeof equipmentItem>[];
    try {
      items = z.array(equipmentItem).max(20).parse(JSON.parse(equipment_json || "[]"));
    } catch (e) {
      return { error: e instanceof z.ZodError ? (e.issues[0]?.message ?? "Check the equipment rows") : "Check the equipment rows" };
    }
    if (new Set(items.map((i) => i.equipment_id)).size !== items.length) return { error: "The same machine is listed twice." };

    const supabase = await createClient();
    if (intent === "schedule") {
      if (!items.length) return { error: "Add at least one machine before confirming the booking." };
      if (!values.start_date) return { error: "Set a start date before confirming the booking.", fieldErrors: { start_date: ["Required to schedule"] } };
      const { data: eq } = await supabase.from("equipment").select("name, status").in("id", items.map((i) => i.equipment_id));
      const blocked = (eq ?? []).filter((e) => e.status === "maintenance" || e.status === "out_of_service");
      if (blocked.length) return { error: `${blocked.map((b) => b.name).join(", ")} is not available (maintenance / out of service).` };
    }

    let jobId = id;
    if (id) {
      const { data: current } = await supabase.from("jobs").select("status").eq("id", id).single();
      if (!current) return { error: "Job not found" };
      if (["invoiced", "cancelled"].includes(current.status)) return { error: "Invoiced or cancelled jobs cannot be edited." };
      const { error } = await supabase.from("jobs").update(values).eq("id", id);
      if (error) return { error: friendlyError(error) };

      const { data: existing } = await supabase.from("job_equipment").select("id, equipment_id").eq("job_id", id);
      const keep = new Set(items.map((i) => i.equipment_id));
      const removed = (existing ?? []).filter((e) => !keep.has(e.equipment_id));
      if (removed.length) {
        const { error: delErr } = await supabase.from("job_equipment").delete().in("id", removed.map((r) => r.id));
        if (delErr) return { error: friendlyError(delErr, "Could not remove equipment (it may already be on a job card).") };
      }
      for (const [index, item] of items.entries()) {
        const row = { job_id: id, equipment_id: item.equipment_id, operator_id: item.operator_id ?? null, rate_type: item.rate_type, rate: item.rate, minimum_hours: item.rate_type === "hourly" ? item.minimum_hours : 0, sort_order: index };
        const match = (existing ?? []).find((e) => e.equipment_id === item.equipment_id);
        const { error: e2 } = match
          ? await supabase.from("job_equipment").update(row).eq("id", match.id)
          : await supabase.from("job_equipment").insert(row);
        if (e2) return { error: friendlyError(e2) };
      }
      if (intent === "schedule" && current.status === "draft") {
        await supabase.from("jobs").update({ status: "scheduled" }).eq("id", id);
      }
    } else {
      const { data, error } = await supabase
        .from("jobs")
        .insert({ ...values, status: "draft", created_by: user.id })
        .select("id")
        .single();
      if (error) return { error: friendlyError(error) };
      jobId = data.id;
      if (items.length) {
        const { error: e2 } = await supabase.from("job_equipment").insert(
          items.map((item, index) => ({ job_id: data.id, equipment_id: item.equipment_id, operator_id: item.operator_id ?? null, rate_type: item.rate_type, rate: item.rate, minimum_hours: item.rate_type === "hourly" ? item.minimum_hours : 0, sort_order: index })),
        );
        if (e2) return { error: friendlyError(e2) };
      }
      if (intent === "schedule") await supabase.from("jobs").update({ status: "scheduled" }).eq("id", data.id);
    }
    revalidatePath("/jobs");
    revalidatePath("/dashboard");
    redirect(`/jobs/${jobId}`);
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: friendlyError(e) };
  }
}

type Transition = "schedule" | "start" | "complete" | "cancel" | "reopen";

export async function transitionJob(jobId: string, transition: Transition, reason?: string): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const id = z.uuid().parse(jobId);
    const supabase = await createClient();
    const { data: job } = await supabase.from("jobs").select("status, start_date, job_equipment(id, equipment(name, status))").eq("id", id).single();
    if (!job) return { error: "Job not found" };

    let error: { message: string } | null = null;
    switch (transition) {
      case "schedule": {
        if (job.status !== "draft") return { error: "Only draft jobs can be scheduled." };
        if (!job.job_equipment.length) return { error: "Assign equipment first." };
        if (!job.start_date) return { error: "Set a start date first." };
        const blocked = job.job_equipment.map((je) => first(je.equipment)).filter((e) => e && ["maintenance", "out_of_service"].includes(e.status));
        if (blocked.length) return { error: `${blocked.map((b) => b!.name).join(", ")} is not available.` };
        ({ error } = await supabase.from("jobs").update({ status: "scheduled" }).eq("id", id));
        break;
      }
      case "start":
        if (!["draft", "scheduled"].includes(job.status)) return { error: "Job is already under way." };
        if (!job.job_equipment.length) return { error: "Assign equipment first." };
        ({ error } = await supabase.from("jobs").update({ status: "active" }).eq("id", id));
        break;
      case "complete":
        ({ error } = await supabase.rpc("complete_job", { p_job_id: id }));
        break;
      case "cancel": {
        if (!reason?.trim()) return { error: "Give a reason for cancelling." };
        if (["invoiced", "ready_to_invoice"].includes(job.status)) {
          const { count } = await supabase.from("invoices").select("id", { count: "exact", head: true }).eq("job_id", id).neq("status", "cancelled");
          if (count) return { error: "Cancel the invoice before cancelling the job." };
        }
        ({ error } = await supabase.from("jobs").update({ status: "cancelled", cancelled_reason: reason.trim().slice(0, 500) }).eq("id", id));
        break;
      }
      case "reopen":
        if (job.status !== "cancelled") return { error: "Only cancelled jobs can be re-opened." };
        ({ error } = await supabase.from("jobs").update({ status: "draft", cancelled_reason: null }).eq("id", id));
        break;
    }
    if (error) return { error: friendlyError(error) };
    revalidatePath(`/jobs/${id}`);
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function openJobCardAsStaff(jobId: string, workDate?: string): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("open_job_card", {
      p_job_id: z.uuid().parse(jobId),
      ...(workDate ? { p_work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(workDate) } : {}),
    });
    if (error) return { error: friendlyError(error) };
    return { ok: true, redirectTo: `/job-cards/${data}` };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function sendJobConfirmation(jobId: string): Promise<ActionState> {
  try {
    const user = await assertUser(STAFF);
    if (!rateLimit(`email:${user.id}`, 30, 60 * 60_000).ok) return { error: "Email limit reached. Try again later." };
    const supabase = await createClient();
    const { data: job } = await supabase
      .from("jobs")
      .select("*, customers(name, email, contact_person), operators(full_name), job_equipment(sort_order, equipment(name))")
      .eq("id", z.uuid().parse(jobId))
      .single();
    if (!job) return { error: "Job not found" };
    const customer = first(job.customers);
    if (!customer?.email) return { error: "The customer has no email address. Add one on the customer profile." };
    const brand = await loadEmailBrand(supabase);
    const { subject, html } = jobConfirmationEmail(brand, {
      contactName: job.contact_person ?? customer.contact_person,
      jobNumber: job.job_number ?? "",
      site: job.site_name,
      siteAddress: job.site_address,
      startDate: job.start_date,
      startTime: job.start_time,
      equipment: [...job.job_equipment].sort((a, b) => a.sort_order - b.sort_order).map((je) => first(je.equipment)?.name ?? ""),
      operator: first(job.operators)?.full_name ?? null,
      po: job.purchase_order_number,
      notes: job.customer_notes,
    });
    const res = await sendLoggedEmail(supabase, user.id, {
      type: "job_confirmation",
      to: customer.email,
      subject,
      html,
      fromName: brand.fromName,
      replyTo: brand.replyTo,
      entityType: "job",
      entityId: job.id,
    });
    revalidatePath(`/jobs/${job.id}`);
    if (!res.ok) return { error: `Email failed: ${res.error}` };
    return { ok: true, message: res.status === "simulated" ? `Simulated send to ${customer.email} (email not configured in development)` : `Confirmation sent to ${customer.email}` };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

// ---------------------------------------------------------------------------
// Job card → invoice
// ---------------------------------------------------------------------------

const ratesSchema = z.record(z.string(), z.coerce.number().min(0).max(10_000_000));

/** Validates, approves outstanding cards and creates the invoice draft atomically. */
export async function generateInvoiceDraft(jobId: string, payload: { extraRates: Record<string, number>; description: string; acknowledgeWarnings: boolean }): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const id = z.uuid().parse(jobId);
    const extraRates = ratesSchema.parse(payload.extraRates ?? {});
    const description = z.string().trim().max(2000).parse(payload.description ?? "");
    const supabase = await createClient();
    const data = await loadJobBilling(supabase, id);
    if (!data) return { error: "Job not found" };

    const input = { job: data.billingJob, equipment: data.equipment, cards: data.cards, defaults: data.defaults, extraRates };
    const issues = checkJobForInvoicing(input);
    const errors = issues.filter((i) => i.level === "error");
    if (errors.length) return { error: errors.map((e) => e.message).join(" ") };
    if (issues.some((i) => i.level === "warning") && !payload.acknowledgeWarnings) {
      return { error: "Please review and acknowledge the warnings before generating the invoice." };
    }
    const result = calculateInvoice(input);
    if (!result.lines.length || result.subtotal <= 0) return { error: "Nothing to invoice — check the job card hours and rates." };

    const { data: invoiceId, error } = await supabase.rpc("create_invoice_from_job", {
      p_job_id: id,
      p_invoice: { description: description || null, vat_rate: data.defaults.vatRate },
      p_items: result.lines.map((l) => ({
        line_type: l.lineType,
        description: l.description,
        quantity: l.quantity,
        unit: l.unit,
        unit_price: l.unitPrice,
        equipment_id: l.equipmentId ?? null,
        job_card_id: l.jobCardId ?? null,
      })),
    });
    if (error) return { error: friendlyError(error) };
    revalidatePath(`/jobs/${id}`);
    revalidatePath("/dashboard");
    revalidatePath("/invoices");
    return { ok: true, redirectTo: `/invoices/${invoiceId}?generated=1` };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function suggestDescription(jobId: string, extraRates: Record<string, number>): Promise<{ text?: string; source?: "ai" | "template"; error?: string }> {
  try {
    const user = await assertUser(STAFF);
    if (!rateLimit(`ai:${user.id}`, 20, 60_000).ok) return { error: "Too many AI requests — wait a moment." };
    const supabase = await createClient();
    const data = await loadJobBilling(supabase, z.uuid().parse(jobId));
    if (!data) return { error: "Job not found" };
    const { data: s } = await supabase.from("company_settings").select("ai_enabled").eq("id", 1).single();
    const result = calculateInvoice({ job: data.billingJob, equipment: data.equipment, cards: data.cards, defaults: data.defaults, extraRates: ratesSchema.parse(extraRates ?? {}) });
    return await suggestInvoiceDescription({ job: data.billingJob, equipment: data.equipment, result, workDescription: data.job.description, useAi: Boolean(s?.ai_enabled) });
  } catch (e) {
    return { error: friendlyError(e) };
  }
}
