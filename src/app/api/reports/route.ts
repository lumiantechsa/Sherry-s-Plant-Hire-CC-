import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildReports } from "@/lib/reports";
import { toCsv } from "@/lib/csv";
import { todayISO } from "@/lib/format";

const FINANCE = new Set(["revenue_month", "revenue_customer", "revenue_equipment"]);

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !isStaff(user.role)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const sp = request.nextUrl.searchParams;
  const report = sp.get("report") ?? "";
  const isAdmin = user.role === "admin";
  if (FINANCE.has(report) && !isAdmin) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const date = (v: string | null, d: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : d);
  const filters = { from: date(sp.get("from"), todayISO(-29)), to: date(sp.get("to"), todayISO()), customer: sp.get("customer") || undefined, equipment: sp.get("equipment") || undefined };
  const supabase = await createClient();
  const r = await buildReports(supabase, filters, isAdmin);
  const f2 = (n: number) => n.toFixed(2);
  const tables: Record<string, (string | number | null)[][]> = {
    revenue_month: [["Month", "Invoices", "Revenue excl VAT", "Revenue incl VAT"], ...r.revenueByMonth.map((m) => [m.month, m.count, f2(m.excl), f2(m.incl)])],
    revenue_customer: [["Customer", "Invoices", "Revenue excl VAT", "Revenue incl VAT"], ...r.revenueByCustomer.map((c) => [c.name, c.count, f2(c.excl), f2(c.incl)])],
    revenue_equipment: [["Equipment", "Hire revenue excl VAT"], ...r.revenueByEquipment.map((e) => [e.name, f2(e.amount)])],
    jobs_customer: [["Customer", "Jobs", "Completed in period"], ...r.jobsByCustomer.map((c) => [c.name, c.total, c.completed])],
    utilisation: [["Equipment", "Days on hire", `Utilisation % (${r.periodDays} days)`, "Hours", "Jobs"], ...r.utilisation.map((u) => [u.name, u.days, (u.utilisation * 100).toFixed(1), f2(u.hours), u.jobs])],
    most_hired: [["Equipment", "Times hired"], ...r.mostHired.map((m) => [m.name, m.count])],
    operators: [["Operator", "Job cards", "Days worked", "Hours worked"], ...r.operators.map((o) => [o.name, o.cards, o.days, f2(o.hours)])],
  };
  const rows = tables[report];
  if (!rows) return NextResponse.json({ error: "Unknown report" }, { status: 404 });
  return new NextResponse("﻿" + toCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="sph-${report}-${filters.from}-to-${filters.to}.csv"` },
  });
}
