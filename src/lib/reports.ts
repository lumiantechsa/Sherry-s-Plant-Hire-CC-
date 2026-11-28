import "server-only";
import type { SupabaseServer } from "@/lib/supabase/server";
import { first } from "@/lib/utils";
import { entryHours } from "@/lib/billing/calculate";
import { daysBetween } from "@/lib/format";

export interface ReportFilters { from: string; to: string; customer?: string; equipment?: string }

const num = (v: unknown) => (v == null ? null : Number(v));

export async function buildReports(supabase: SupabaseServer, f: ReportFilters, includeFinance: boolean) {
  let invQ = supabase
    .from("invoices")
    .select("id, customer_id, customer_name, invoice_date, subtotal, total, status, approved_at, created_at, jobs(completed_at, actual_completion_date), invoice_items(equipment_id, amount, line_type)")
    .not("invoice_number", "is", null)
    .neq("status", "cancelled")
    .gte("invoice_date", f.from)
    .lte("invoice_date", f.to);
  if (f.customer) invQ = invQ.eq("customer_id", f.customer);

  let cardQ = supabase
    .from("job_cards")
    .select("id, work_date, status, total_hours, operator_id, operators(full_name), job_card_entries(entry_type, equipment_id, hours, meter_start, meter_finish), jobs!inner(id, customer_id, customers(name))")
    .neq("status", "open")
    .gte("work_date", f.from)
    .lte("work_date", f.to);
  if (f.customer) cardQ = cardQ.eq("jobs.customer_id", f.customer);

  let jobQ = supabase
    .from("jobs")
    .select("id, status, customer_id, customers(name), start_date, actual_completion_date, job_equipment(equipment_id)")
    .neq("status", "cancelled")
    .or(`and(start_date.gte.${f.from},start_date.lte.${f.to}),and(actual_completion_date.gte.${f.from},actual_completion_date.lte.${f.to})`);
  if (f.customer) jobQ = jobQ.eq("customer_id", f.customer);

  const [{ data: invoices }, { data: cards }, { data: jobs }, { data: equipment }, { data: awaiting }] = await Promise.all([
    includeFinance ? invQ : Promise.resolve({ data: [] as never[] }),
    cardQ,
    jobQ,
    supabase.from("equipment").select("id, name, asset_number").eq("is_active", true).order("asset_number"),
    supabase.from("jobs_awaiting_invoice").select("id"),
  ]);
  const eqName = new Map((equipment ?? []).map((e) => [e.id, `${e.name} (${e.asset_number})`]));
  const periodDays = Math.max(1, daysBetween(f.from, f.to) + 1);

  // Revenue
  const byMonth = new Map<string, { excl: number; incl: number; count: number }>();
  const byCustomer = new Map<string, { name: string; excl: number; incl: number; count: number }>();
  const byEquipment = new Map<string, number>();
  const turnaround: number[] = [];
  for (const i of invoices ?? []) {
    const m = i.invoice_date.slice(0, 7);
    const bm = byMonth.get(m) ?? { excl: 0, incl: 0, count: 0 };
    bm.excl += Number(i.subtotal); bm.incl += Number(i.total); bm.count++;
    byMonth.set(m, bm);
    const bc = byCustomer.get(i.customer_id) ?? { name: i.customer_name, excl: 0, incl: 0, count: 0 };
    bc.excl += Number(i.subtotal); bc.incl += Number(i.total); bc.count++;
    byCustomer.set(i.customer_id, bc);
    for (const it of i.invoice_items) {
      if (it.equipment_id && (!f.equipment || it.equipment_id === f.equipment)) byEquipment.set(it.equipment_id, (byEquipment.get(it.equipment_id) ?? 0) + Number(it.amount));
    }
    const job = first(i.jobs);
    if (job?.completed_at && i.approved_at) turnaround.push((Date.parse(i.approved_at) - Date.parse(job.completed_at)) / 86_400_000);
  }

  // Hours & utilisation from job cards
  const eqStats = new Map<string, { hours: number; days: Set<string>; jobs: Set<string> }>();
  const opStats = new Map<string, { name: string; cards: number; hours: number; days: Set<string> }>();
  let totalHours = 0;
  for (const c of cards ?? []) {
    const job = first(c.jobs);
    for (const e of c.job_card_entries) {
      if (e.entry_type !== "equipment" || !e.equipment_id) continue;
      if (f.equipment && e.equipment_id !== f.equipment) continue;
      const h = entryHours({ id: "", entryType: "equipment", jobEquipmentId: null, equipmentId: null, description: null, meterStart: num(e.meter_start), meterFinish: num(e.meter_finish), hours: num(e.hours), quantity: null, loads: null, unit: null }, { totalHours: num(c.total_hours) });
      const s = eqStats.get(e.equipment_id) ?? { hours: 0, days: new Set(), jobs: new Set() };
      s.hours += h; s.days.add(c.work_date); if (job) s.jobs.add(job.id);
      eqStats.set(e.equipment_id, s);
      totalHours += h;
    }
    const opName = first(c.operators)?.full_name ?? "Unassigned / office";
    const key = c.operator_id ?? "none";
    const o = opStats.get(key) ?? { name: opName, cards: 0, hours: 0, days: new Set() };
    o.cards++; o.hours += Number(c.total_hours ?? 0); o.days.add(c.work_date);
    opStats.set(key, o);
  }

  // Jobs
  const jobsByCustomer = new Map<string, { name: string; total: number; completed: number }>();
  const hiredCount = new Map<string, number>();
  let completed = 0;
  for (const j of jobs ?? []) {
    const isDone = ["completed", "awaiting_approval", "ready_to_invoice", "invoiced"].includes(j.status);
    const doneInRange = isDone && j.actual_completion_date && j.actual_completion_date >= f.from && j.actual_completion_date <= f.to;
    if (doneInRange) completed++;
    const name = first(j.customers)?.name ?? "";
    const b = jobsByCustomer.get(j.customer_id) ?? { name, total: 0, completed: 0 };
    b.total++; if (doneInRange) b.completed++;
    jobsByCustomer.set(j.customer_id, b);
    for (const je of j.job_equipment) {
      if (f.equipment && je.equipment_id !== f.equipment) continue;
      hiredCount.set(je.equipment_id, (hiredCount.get(je.equipment_id) ?? 0) + 1);
    }
  }

  const sortDesc = <T,>(arr: T[], k: (t: T) => number) => arr.sort((a, b) => k(b) - k(a));
  return {
    periodDays,
    summary: {
      revenueExcl: [...byMonth.values()].reduce((s, m) => s + m.excl, 0),
      revenueIncl: [...byMonth.values()].reduce((s, m) => s + m.incl, 0),
      invoices: invoices?.length ?? 0,
      totalHours,
      jobsCompleted: completed,
      awaitingInvoice: awaiting?.length ?? 0,
      avgDaysToInvoice: turnaround.length ? turnaround.reduce((a, b) => a + b, 0) / turnaround.length : null,
    },
    revenueByMonth: [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({ month, ...v })),
    revenueByCustomer: sortDesc([...byCustomer.values()], (x) => x.excl),
    revenueByEquipment: sortDesc([...byEquipment.entries()].map(([id, amount]) => ({ id, name: eqName.get(id) ?? "Retired equipment", amount })), (x) => x.amount),
    jobsByCustomer: sortDesc([...jobsByCustomer.values()], (x) => x.total),
    utilisation: (equipment ?? [])
      .filter((e) => !f.equipment || e.id === f.equipment)
      .map((e) => {
        const s = eqStats.get(e.id);
        return { id: e.id, name: `${e.name} (${e.asset_number})`, hours: s?.hours ?? 0, days: s?.days.size ?? 0, jobs: s?.jobs.size ?? 0, utilisation: (s?.days.size ?? 0) / periodDays };
      })
      .sort((a, b) => b.utilisation - a.utilisation || b.hours - a.hours),
    mostHired: sortDesc([...hiredCount.entries()].map(([id, count]) => ({ id, name: eqName.get(id) ?? "Retired equipment", count })), (x) => x.count),
    operators: sortDesc([...opStats.values()].map((o) => ({ name: o.name, cards: o.cards, hours: o.hours, days: o.days.size })), (x) => x.hours),
  };
}

export type Reports = Awaited<ReturnType<typeof buildReports>>;
