import "server-only";
import type { SupabaseServer } from "@/lib/supabase/server";
import { escapeFilterValue, first } from "@/lib/utils";
import { formatMoney } from "@/lib/format";
import { INVOICE_STATUS, JOB_STATUS, EQUIPMENT_STATUS } from "@/lib/constants";

export interface SearchResult {
  type: "job" | "customer" | "invoice" | "equipment" | "job_card";
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export async function globalSearch(supabase: SupabaseServer, raw: string, perType = 5): Promise<SearchResult[]> {
  const term = escapeFilterValue(raw).slice(0, 80);
  if (term.length < 2) return [];
  const p = `%${term}%`;

  const [customers, jobs, invoices, equipment, cards] = await Promise.all([
    supabase
      .from("customers")
      .select("id, name, contact_person, phone, email")
      .or(`name.ilike.${p},contact_person.ilike.${p},email.ilike.${p},phone.ilike.${p},vat_number.ilike.${p}`)
      .limit(perType),
    supabase
      .from("jobs")
      .select("id, job_number, status, site_name, purchase_order_number, contact_person, customers(name)")
      .or(`job_number.ilike.${p},purchase_order_number.ilike.${p},customer_reference.ilike.${p},site_name.ilike.${p},contact_person.ilike.${p}`)
      .order("created_at", { ascending: false })
      .limit(perType),
    supabase
      .from("invoices")
      .select("id, invoice_number, status, customer_name, total, purchase_order_number")
      .or(`invoice_number.ilike.${p},customer_name.ilike.${p},purchase_order_number.ilike.${p}`)
      .order("created_at", { ascending: false })
      .limit(perType),
    supabase
      .from("equipment")
      .select("id, name, asset_number, registration_number, status")
      .or(`name.ilike.${p},asset_number.ilike.${p},registration_number.ilike.${p},serial_number.ilike.${p},make.ilike.${p},model.ilike.${p}`)
      .limit(perType),
    supabase.from("job_cards").select("id, card_number, work_date, status").ilike("card_number", p).limit(3),
  ]);

  const results: SearchResult[] = [];
  for (const j of jobs.data ?? []) {
    results.push({
      type: "job",
      id: j.id,
      title: `${j.job_number} · ${first(j.customers)?.name ?? ""}`,
      subtitle: [JOB_STATUS[j.status].label, j.site_name, j.purchase_order_number && `PO ${j.purchase_order_number}`].filter(Boolean).join(" · "),
      href: `/jobs/${j.id}`,
    });
  }
  for (const c of customers.data ?? []) {
    results.push({ type: "customer", id: c.id, title: c.name, subtitle: [c.contact_person, c.phone, c.email].filter(Boolean).join(" · "), href: `/customers/${c.id}` });
  }
  for (const i of invoices.data ?? []) {
    results.push({
      type: "invoice",
      id: i.id,
      title: `${i.invoice_number ?? "Draft invoice"} · ${i.customer_name}`,
      subtitle: [INVOICE_STATUS[i.status].label, formatMoney(i.total), i.purchase_order_number && `PO ${i.purchase_order_number}`].filter(Boolean).join(" · "),
      href: `/invoices/${i.id}`,
    });
  }
  for (const e of equipment.data ?? []) {
    results.push({
      type: "equipment",
      id: e.id,
      title: `${e.asset_number} · ${e.name}`,
      subtitle: [EQUIPMENT_STATUS[e.status].label, e.registration_number && `Reg ${e.registration_number}`].filter(Boolean).join(" · "),
      href: `/equipment/${e.id}`,
    });
  }
  for (const c of cards.data ?? []) {
    results.push({ type: "job_card", id: c.id, title: c.card_number ?? "Job card", subtitle: c.work_date, href: `/job-cards/${c.id}` });
  }
  return results;
}
