import "server-only";
import type { SupabaseServer } from "@/lib/supabase/server";
import { INVOICE_STATUSES, type InvoiceStatus } from "@/lib/constants";
import { escapeFilterValue } from "@/lib/utils";

export interface InvoiceFilters {
  q?: string;
  status?: string;
  customer?: string;
  from?: string;
  to?: string;
  min?: string;
  max?: string;
}

const isDate = (v?: string) => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));

/** Shared by the invoice list and the accounting export so both see the same rows. */
export function invoiceQuery(supabase: SupabaseServer, f: InvoiceFilters, select: string) {
  let q = supabase.from("invoices").select(select).order("invoice_date", { ascending: false }).order("created_at", { ascending: false }).limit(1000);
  if (f.status === "outstanding") q = q.in("status", ["approved", "sent", "partially_paid", "overdue"]);
  else if (f.status === "unapproved") q = q.in("status", ["draft", "awaiting_approval"]);
  else if (f.status && INVOICE_STATUSES.includes(f.status as InvoiceStatus)) q = q.eq("status", f.status as InvoiceStatus);
  if (f.customer && /^[0-9a-f-]{36}$/i.test(f.customer)) q = q.eq("customer_id", f.customer);
  if (isDate(f.from)) q = q.gte("invoice_date", f.from!);
  if (isDate(f.to)) q = q.lte("invoice_date", f.to!);
  if (f.min && Number.isFinite(Number(f.min))) q = q.gte("total", Number(f.min));
  if (f.max && Number.isFinite(Number(f.max))) q = q.lte("total", Number(f.max));
  const term = escapeFilterValue(f.q ?? "");
  if (term) q = q.or(`invoice_number.ilike.%${term}%,customer_name.ilike.%${term}%,purchase_order_number.ilike.%${term}%,site_name.ilike.%${term}%`);
  return q;
}
