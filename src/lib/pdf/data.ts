import "server-only";
import type { SupabaseServer } from "@/lib/supabase/server";
import { first } from "@/lib/utils";
import { entryHours } from "@/lib/billing/calculate";
import type { PdfInvoice } from "./invoice-pdf";
import type { PdfJobCard } from "./job-card-pdf";

export async function loadInvoiceForPdf(supabase: SupabaseServer, id: string): Promise<PdfInvoice | null> {
  const { data: inv } = await supabase.from("invoices").select("*, jobs(job_number), invoice_items(*)").eq("id", id).maybeSingle();
  if (!inv) return null;
  return {
    invoiceNumber: inv.invoice_number,
    status: inv.status,
    invoiceDate: inv.invoice_date,
    dueDate: inv.due_date,
    customerName: inv.customer_name,
    customerVat: inv.customer_vat_number,
    customerReg: inv.customer_registration_number,
    billingAddress: inv.billing_address,
    contactPerson: inv.contact_person,
    jobNumber: first(inv.jobs)?.job_number ?? "",
    po: inv.purchase_order_number,
    customerRef: inv.customer_reference,
    siteName: inv.site_name,
    siteAddress: inv.site_address,
    periodStart: inv.hire_period_start,
    periodEnd: inv.hire_period_end,
    description: inv.description,
    notes: inv.notes,
    lines: [...inv.invoice_items].sort((a, b) => a.sort_order - b.sort_order).map((l) => ({ description: l.description, quantity: Number(l.quantity), unit: l.unit, unitPrice: Number(l.unit_price), amount: Number(l.amount) })),
    subtotal: Number(inv.subtotal),
    vatRate: Number(inv.vat_rate),
    vatAmount: Number(inv.vat_amount),
    total: Number(inv.total),
    amountPaid: Number(inv.amount_paid),
  };
}

export async function loadJobCardForPdf(supabase: SupabaseServer, id: string): Promise<(PdfJobCard & { customerEmail: string | null; contactPerson: string | null; jobId: string }) | null> {
  const { data: c } = await supabase
    .from("job_cards")
    .select("*, operators(full_name), job_card_entries(*), job_card_signatures(*), jobs(id, job_number, site_name, site_address, purchase_order_number, contact_person, customers(name, email))")
    .eq("id", id)
    .maybeSingle();
  if (!c) return null;
  const job = first(c.jobs);
  const customer = first(job?.customers ?? null);
  const entries = [...c.job_card_entries].sort((a, b) => a.sort_order - b.sort_order);
  const num = (v: unknown) => (v == null ? null : Number(v));
  return {
    jobId: job?.id ?? "",
    customerEmail: customer?.email ?? null,
    contactPerson: job?.contact_person ?? null,
    cardNumber: c.card_number ?? "",
    status: c.status,
    workDate: c.work_date,
    jobNumber: job?.job_number ?? "",
    customerName: customer?.name ?? "",
    siteName: job?.site_name ?? null,
    siteAddress: job?.site_address ?? null,
    po: job?.purchase_order_number ?? null,
    operatorName: first(c.operators)?.full_name ?? null,
    arrival: c.arrival_time,
    start: c.start_time,
    finish: c.finish_time,
    breakMinutes: c.break_minutes,
    travelMinutes: c.travel_minutes,
    totalHours: num(c.total_hours),
    fuel: c.fuel_litres || c.fuel_notes ? `${c.fuel_litres ? `${c.fuel_litres} L` : ""} ${c.fuel_notes ?? ""}`.trim() : null,
    siteNotes: c.site_notes,
    operatorComments: c.operator_comments,
    customerComments: c.customer_comments,
    machines: entries
      .filter((e) => e.entry_type === "equipment")
      .map((e) => ({
        name: e.description ?? "Equipment",
        meterStart: num(e.meter_start),
        meterFinish: num(e.meter_finish),
        hours: entryHours({ id: e.id, entryType: "equipment", jobEquipmentId: null, equipmentId: null, description: null, meterStart: num(e.meter_start), meterFinish: num(e.meter_finish), hours: num(e.hours), quantity: null, loads: null, unit: null }, { totalHours: num(c.total_hours) }),
        loads: e.loads,
      })),
    extras: entries.filter((e) => e.entry_type !== "equipment").map((e) => ({ type: e.entry_type, description: e.description ?? "", quantity: num(e.quantity ?? e.hours), unit: e.unit })),
    signatures: c.job_card_signatures.map((sg) => ({ type: sg.signer_type as "customer" | "operator", name: sg.signer_name, signedAt: sg.signed_at, strokes: sg.strokes, width: sg.canvas_width, height: sg.canvas_height, comment: sg.comment })),
  };
}
