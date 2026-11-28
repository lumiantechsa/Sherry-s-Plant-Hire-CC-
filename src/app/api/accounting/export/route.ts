import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getAccountingProvider, type AccountingInvoice } from "@/lib/accounting";
import { invoiceQuery } from "@/lib/invoice-filters";
import { loadPdfCompany } from "@/lib/pdf/shared";
import { renderRegisterPdf } from "@/lib/pdf/register-pdf";
import { rateLimit } from "@/lib/rate-limit";
import { first } from "@/lib/utils";

export const runtime = "nodejs";

interface Row {
  id: string; invoice_number: string | null; invoice_date: string; due_date: string | null; status: string; customer_name: string;
  customer_vat_number: string | null; billing_email: string | null; purchase_order_number: string | null; description: string | null;
  vat_rate: number; subtotal: number; vat_amount: number; total: number; amount_paid: number;
  jobs: { job_number: string | null } | { job_number: string | null }[] | null;
  invoice_items: { description: string; quantity: number; unit: string | null; unit_price: number; amount: number; line_type: string; sort_order: number }[];
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !isStaff(user.role)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (!rateLimit(`export:${user.id}`, 30, 60_000).ok) return NextResponse.json({ error: "Too many exports" }, { status: 429 });
  const sp = request.nextUrl.searchParams;
  const type = sp.get("type") === "customers" ? "customers" : "invoices";
  const format = sp.get("format") === "pdf" ? "pdf" : "csv";
  const provider = getAccountingProvider();
  const supabase = await createClient();

  if (type === "customers") {
    const { data } = await supabase.from("customers").select("*").eq("is_active", true).order("name");
    const file = await provider.exportCustomers(
      (data ?? []).map((c) => ({ id: c.id, name: c.name, contactPerson: c.contact_person, email: c.email, billingEmail: c.billing_email, phone: c.phone, vatNumber: c.vat_number, registrationNumber: c.registration_number, address: c.address, billingAddress: c.billing_address, paymentTermsDays: c.payment_terms_days })),
    );
    return fileResponse(file.body, file.contentType, file.filename);
  }

  const filters = Object.fromEntries(["q", "status", "customer", "from", "to", "min", "max"].map((k) => [k, sp.get(k) ?? undefined]));
  const { data, error } = await invoiceQuery(supabase, filters, "*, jobs(job_number), invoice_items(*)").not("invoice_number", "is", null).neq("status", "cancelled");
  if (error) return NextResponse.json({ error: "Export failed" }, { status: 500 });
  const rows = (data ?? []) as unknown as Row[];
  const invoices: AccountingInvoice[] = rows.map((r) => ({
    id: r.id,
    invoiceNumber: r.invoice_number!,
    invoiceDate: r.invoice_date,
    dueDate: r.due_date,
    status: r.status,
    customerName: r.customer_name,
    customerVatNumber: r.customer_vat_number,
    customerEmail: r.billing_email,
    jobNumber: first(r.jobs)?.job_number ?? "",
    purchaseOrderNumber: r.purchase_order_number,
    description: r.description,
    vatRate: Number(r.vat_rate),
    subtotal: Number(r.subtotal),
    vatAmount: Number(r.vat_amount),
    total: Number(r.total),
    amountPaid: Number(r.amount_paid),
    lines: [...r.invoice_items].sort((a, b) => a.sort_order - b.sort_order).map((l) => ({ description: l.description, quantity: Number(l.quantity), unit: l.unit, unitPrice: Number(l.unit_price), amount: Number(l.amount), lineType: l.line_type })),
  }));

  if (sp.get("mark") === "1" && invoices.length) {
    await supabase.rpc("mark_invoices_exported", { p_invoice_ids: invoices.map((i) => i.id), p_reference: `${provider.id}-${new Date().toISOString().slice(0, 10)}` });
  }

  if (format === "pdf") {
    const co = await loadPdfCompany(supabase);
    const title = `Invoice register${filters.from || filters.to ? ` ${filters.from ?? "…"} to ${filters.to ?? "…"}` : ""}`;
    const pdf = await renderRegisterPdf(
      co,
      invoices.map((i) => ({ number: i.invoiceNumber, date: i.invoiceDate, customer: i.customerName, job: i.jobNumber, po: i.purchaseOrderNumber, status: i.status, subtotal: i.subtotal, vat: i.vatAmount, total: i.total, paid: i.amountPaid })),
      title,
    );
    return fileResponse(new Uint8Array(pdf), "application/pdf", `sph-invoice-register-${new Date().toISOString().slice(0, 10)}.pdf`);
  }
  const file = await provider.exportInvoices(invoices);
  return fileResponse(file.body, file.contentType, file.filename);
}

function fileResponse(body: string | Uint8Array, contentType: string, filename: string) {
  return new NextResponse(typeof body === "string" ? body : new Uint8Array(body), {
    headers: { "Content-Type": contentType, "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" },
  });
}
