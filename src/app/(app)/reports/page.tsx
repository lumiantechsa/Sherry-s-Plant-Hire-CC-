import type { Metadata } from "next";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildReports } from "@/lib/reports";
import { PrintButton } from "./print-button";
import { formatMoney, formatNumber, todayISO } from "@/lib/format";

export const metadata: Metadata = { title: "Reports" };

function Bar({ value, max }: { value: number; max: number }) {
  return (
    <div className="h-2 w-full min-w-[80px] rounded-full bg-canvas" aria-hidden>
      <div className="h-2 rounded-full bg-brand" style={{ width: `${max > 0 && value > 0 ? Math.max(2, (value / max) * 100) : 0}%` }} />
    </div>
  );
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; customer?: string; equipment?: string }> }) {
  const user = await requireUser(STAFF);
  const sp = await searchParams;
  const isAdmin = user.role === "admin";
  const today = todayISO();
  const valid = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const filters = { from: valid(sp.from) ?? todayISO(-29), to: valid(sp.to) ?? today, customer: sp.customer || undefined, equipment: sp.equipment || undefined };
  const supabase = await createClient();
  const [r, { data: customers }, { data: equipment }] = await Promise.all([
    buildReports(supabase, filters, isAdmin),
    supabase.from("customers").select("id, name").order("name"),
    supabase.from("equipment").select("id, name, asset_number").order("asset_number"),
  ]);
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]).toString();
  const csv = (report: string) => (
    <Button asChild variant="ghost" size="sm" className="no-print"><a href={`/api/reports?report=${report}&${qs}`}><Download /> CSV</a></Button>
  );
  const maxMonth = Math.max(0, ...r.revenueByMonth.map((m) => m.excl));
  const maxCust = Math.max(0, ...r.revenueByCustomer.map((m) => m.excl));
  const maxEq = Math.max(0, ...r.revenueByEquipment.map((m) => m.amount));
  const maxOpHours = Math.max(0, ...r.operators.map((o) => o.hours));

  return (
    <div>
      <PageHeader title="Reports" subtitle={`${filters.from} to ${filters.to}${isAdmin ? "" : " · operational reports"}`} />
      <Card className="no-print mb-5">
        <form className="flex flex-wrap items-end gap-2 p-3 sm:px-5">
          <label className="text-xs font-semibold text-muted">From<Input type="date" name="from" defaultValue={filters.from} className="mt-1 w-40" /></label>
          <label className="text-xs font-semibold text-muted">To<Input type="date" name="to" defaultValue={filters.to} className="mt-1 w-40" /></label>
          <Select name="customer" defaultValue={filters.customer ?? ""} className="w-56" aria-label="Customer">
            <option value="">All customers</option>
            {(customers ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select name="equipment" defaultValue={filters.equipment ?? ""} className="w-56" aria-label="Equipment">
            <option value="">All equipment</option>
            {(equipment ?? []).map((e) => <option key={e.id} value={e.id}>{e.asset_number} · {e.name}</option>)}
          </Select>
          <Button type="submit" variant="dark">Apply</Button>
          <div className="flex-1" />
          <PrintButton />
        </form>
      </Card>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {isAdmin && <StatCard label="Revenue (excl. VAT)" value={formatMoney(r.summary.revenueExcl)} hint={`${r.summary.invoices} invoices`} />}
        <StatCard label="Total hire hours" value={formatNumber(r.summary.totalHours, 1)} />
        <StatCard label="Jobs completed" value={r.summary.jobsCompleted} />
        <StatCard label="Awaiting invoice" value={r.summary.awaitingInvoice} highlight={r.summary.awaitingInvoice > 0} href="/dashboard#awaiting-invoice" />
        {isAdmin && <StatCard label="Avg. completion → invoice" value={r.summary.avgDaysToInvoice != null ? `${r.summary.avgDaysToInvoice.toFixed(1)} days` : "—"} />}
        <StatCard label="Fleet utilisation" value={`${r.utilisation.length ? ((r.utilisation.reduce((s, u) => s + u.utilisation, 0) / r.utilisation.length) * 100).toFixed(0) : 0}%`} hint="Avg. days on hire / days in period" />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {isAdmin && (
          <>
            <Card>
              <CardHeader title="Revenue by month" action={csv("revenue_month")} />
              <Table>
                <THead><tr><TH>Month</TH><TH className="w-1/3" /><TH className="text-right">Invoices</TH><TH className="text-right">Excl. VAT</TH><TH className="text-right">Incl. VAT</TH></tr></THead>
                <TBody>
                  {r.revenueByMonth.map((m) => (
                    <TR key={m.month}><TD className="font-semibold">{m.month}</TD><TD><Bar value={m.excl} max={maxMonth} /></TD><TD className="text-right tabular">{m.count}</TD><TD className="text-right tabular">{formatMoney(m.excl)}</TD><TD className="text-right tabular">{formatMoney(m.incl)}</TD></TR>
                  ))}
                  {!r.revenueByMonth.length && <TR><TD colSpan={5} className="text-muted">No approved invoices in this period.</TD></TR>}
                </TBody>
              </Table>
            </Card>
            <Card>
              <CardHeader title="Revenue by customer" action={csv("revenue_customer")} />
              <Table>
                <THead><tr><TH>Customer</TH><TH className="w-1/3" /><TH className="text-right">Invoices</TH><TH className="text-right">Excl. VAT</TH></tr></THead>
                <TBody>
                  {r.revenueByCustomer.map((c) => (
                    <TR key={c.name}><TD className="font-semibold">{c.name}</TD><TD><Bar value={c.excl} max={maxCust} /></TD><TD className="text-right tabular">{c.count}</TD><TD className="text-right tabular">{formatMoney(c.excl)}</TD></TR>
                  ))}
                  {!r.revenueByCustomer.length && <TR><TD colSpan={4} className="text-muted">No data.</TD></TR>}
                </TBody>
              </Table>
            </Card>
            <Card>
              <CardHeader title="Revenue by equipment" description="Equipment hire lines only (excl. transport & labour)." action={csv("revenue_equipment")} />
              <Table>
                <THead><tr><TH>Equipment</TH><TH className="w-1/3" /><TH className="text-right">Excl. VAT</TH></tr></THead>
                <TBody>
                  {r.revenueByEquipment.map((e) => (
                    <TR key={e.id}><TD className="font-semibold">{e.name}</TD><TD><Bar value={e.amount} max={maxEq} /></TD><TD className="text-right tabular">{formatMoney(e.amount)}</TD></TR>
                  ))}
                  {!r.revenueByEquipment.length && <TR><TD colSpan={3} className="text-muted">No data.</TD></TR>}
                </TBody>
              </Table>
            </Card>
          </>
        )}
        <Card>
          <CardHeader title="Equipment utilisation" description={`Days with an approved/submitted job card out of ${r.periodDays} days.`} action={csv("utilisation")} />
          <Table>
            <THead><tr><TH>Equipment</TH><TH className="w-1/4" /><TH className="text-right">Util.</TH><TH className="text-right">Days</TH><TH className="text-right">Hours</TH></tr></THead>
            <TBody>
              {r.utilisation.map((u) => (
                <TR key={u.id}><TD className="font-semibold">{u.name}</TD><TD><Bar value={u.utilisation} max={1} /></TD><TD className="text-right tabular">{(u.utilisation * 100).toFixed(0)}%</TD><TD className="text-right tabular">{u.days}</TD><TD className="text-right tabular">{u.hours.toFixed(1)}</TD></TR>
              ))}
            </TBody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="Most frequently hired" action={csv("most_hired")} />
          <Table>
            <THead><tr><TH>Equipment</TH><TH className="text-right">Times hired</TH></tr></THead>
            <TBody>
              {r.mostHired.map((m) => <TR key={m.id}><TD className="font-semibold">{m.name}</TD><TD className="text-right tabular">{m.count}</TD></TR>)}
              {!r.mostHired.length && <TR><TD colSpan={2} className="text-muted">No hires in this period.</TD></TR>}
            </TBody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="Jobs by customer" action={csv("jobs_customer")} />
          <Table>
            <THead><tr><TH>Customer</TH><TH className="text-right">Jobs</TH><TH className="text-right">Completed</TH></tr></THead>
            <TBody>
              {r.jobsByCustomer.map((c) => <TR key={c.name}><TD className="font-semibold">{c.name}</TD><TD className="text-right tabular">{c.total}</TD><TD className="text-right tabular">{c.completed}</TD></TR>)}
              {!r.jobsByCustomer.length && <TR><TD colSpan={3} className="text-muted">No jobs in this period.</TD></TR>}
            </TBody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="Operator activity" action={csv("operators")} />
          <Table>
            <THead><tr><TH>Operator</TH><TH className="w-1/4" /><TH className="text-right">Job cards</TH><TH className="text-right">Days</TH><TH className="text-right">Hours</TH></tr></THead>
            <TBody>
              {r.operators.map((o) => <TR key={o.name}><TD className="font-semibold">{o.name}</TD><TD><Bar value={o.hours} max={maxOpHours} /></TD><TD className="text-right tabular">{o.cards}</TD><TD className="text-right tabular">{o.days}</TD><TD className="text-right tabular">{o.hours.toFixed(1)}</TD></TR>)}
              {!r.operators.length && <TR><TD colSpan={5} className="text-muted">No job cards in this period.</TD></TR>}
            </TBody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
