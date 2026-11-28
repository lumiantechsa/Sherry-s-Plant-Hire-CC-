import Link from "next/link";
import type { Metadata } from "next";
import { Briefcase, CalendarDays, ClipboardList, FileClock, FileText, Truck, Wallet, ClipboardCheck, ArrowRight, Plus } from "lucide-react";
import { StatCard } from "@/components/app/stat-card";
import { ActivityList, ACTIVITY_FILTER, type ActivityLog } from "@/components/app/activity-list";
import { JobStatusBadge } from "@/components/app/status-badges";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireUser, STAFF } from "@/lib/auth";
import { getBranding } from "@/lib/branding";
import { createClient } from "@/lib/supabase/server";
import { EQUIPMENT_STATUS, type EquipmentStatus } from "@/lib/constants";
import { daysBetween, formatDate, formatMoney, todayISO } from "@/lib/format";
import { first } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireUser(STAFF);
  const supabase = await createClient();
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;
  const isAdmin = user.role === "admin";

  const [branding, active, todayJobs, equipment, openCards, awaiting, drafts, monthInvoices, activity] = await Promise.all([
    getBranding(),
    supabase
      .from("jobs")
      .select("id, job_number, start_date, status, site_name, customers(name), operators(full_name), job_equipment(sort_order, equipment(name))")
      .eq("status", "active")
      .order("start_date"),
    supabase.from("jobs").select("id", { count: "exact", head: true }).in("status", ["scheduled", "active"]).lte("start_date", today).or(`expected_end_date.gte.${today},expected_end_date.is.null`),
    supabase.from("equipment").select("status").eq("is_active", true),
    supabase.from("job_cards").select("id", { count: "exact", head: true }).eq("status", "open"),
    supabase.from("jobs_awaiting_invoice").select("*").order("completed_at"),
    supabase.from("invoices").select("id", { count: "exact", head: true }).in("status", ["draft", "awaiting_approval"]),
    supabase.from("invoices").select("total, status").gte("invoice_date", monthStart).not("invoice_number", "is", null).neq("status", "cancelled"),
    supabase
      .from("audit_logs")
      .select("id, occurred_at, actor_name, entity_type, entity_id, entity_label, action, summary, changes")
      .or(ACTIVITY_FILTER)
      .order("occurred_at", { ascending: false })
      .limit(14),
  ]);

  const eqCounts = Object.fromEntries((["available", "hired_out", "reserved", "maintenance", "out_of_service"] as EquipmentStatus[]).map((s) => [s, (equipment.data ?? []).filter((e) => e.status === s).length]));
  const revenue = (monthInvoices.data ?? []).reduce((s, i) => s + Number(i.total), 0);
  const awaitingRows = awaiting.data ?? [];
  const fleet = equipment.data?.length ?? 0;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-display text-sm font-semibold uppercase tracking-[0.2em] text-brand-dark">{branding.tagline}</p>
          <h1 className="font-display text-[28px] font-bold uppercase leading-tight tracking-wide text-ink">Operations dashboard</h1>
          <p className="text-sm text-muted">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Johannesburg" })}</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline"><Link href="/job-cards?tab=review"><ClipboardCheck /> Review job cards</Link></Button>
          <Button asChild><Link href="/jobs/new"><Plus /> New job</Link></Button>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Active jobs" value={active.data?.length ?? 0} icon={Briefcase} href="/jobs?tab=active" />
        <StatCard label="Jobs today" value={todayJobs.count ?? 0} icon={CalendarDays} href="/jobs?tab=open" />
        <StatCard label="Equipment out" value={`${eqCounts.hired_out}/${fleet}`} icon={Truck} href="/equipment?status=hired_out" />
        <StatCard label="Job cards in progress" value={openCards.count ?? 0} icon={ClipboardList} href="/job-cards?tab=open" />
        <StatCard label="Completed — awaiting invoice" value={awaitingRows.length} icon={FileClock} highlight={awaitingRows.length > 0} href="#awaiting-invoice" hint={awaitingRows.length ? "Turn job cards into invoices" : "All caught up"} />
        <StatCard label="Draft invoices" value={drafts.count ?? 0} icon={FileText} href="/invoices?status=unapproved" />
        <StatCard label="Invoices this month" value={monthInvoices.data?.length ?? 0} icon={FileText} href={`/invoices?from=${monthStart}`} />
        {isAdmin ? (
          <StatCard label="Revenue this month" value={formatMoney(revenue)} icon={Wallet} hint="Approved invoices incl. VAT" />
        ) : (
          <StatCard label="Equipment available" value={eqCounts.available} icon={Truck} href="/equipment?status=available" />
        )}
      </div>

      <Card id="awaiting-invoice" className="mb-5 scroll-mt-20 border-brand">
        <CardHeader
          className="bg-brand-50/70"
          title="Awaiting invoice"
          description="Completed jobs with no invoice yet. One click turns the signed job cards into an invoice draft — no retyping."
        />
        {awaitingRows.length === 0 ? (
          <EmptyState icon={FileClock} title="Nothing waiting" description="Every completed job has been invoiced." />
        ) : (
          <Table>
            <THead><tr><TH>Customer</TH><TH>Job</TH><TH>Equipment</TH><TH>Completed</TH><TH className="text-right">Total hours</TH><TH>Status</TH><TH /></tr></THead>
            <TBody>
              {awaitingRows.map((j) => (
                <TR key={j.id}>
                  <TD className="whitespace-normal font-semibold">{j.customer_name}</TD>
                  <TD><Link href={`/jobs/${j.id}`} className="hover:underline">{j.job_number}</Link></TD>
                  <TD className="min-w-[160px] whitespace-normal text-muted">{j.equipment_names}</TD>
                  <TD>{formatDate(j.actual_completion_date ?? j.completed_at)}{j.actual_completion_date && <span className="ml-1 text-xs text-muted">({daysBetween(j.actual_completion_date, today)}d ago)</span>}</TD>
                  <TD className="text-right font-semibold tabular">{Number(j.total_hours ?? 0).toFixed(1)}</TD>
                  <TD><JobStatusBadge status={j.status!} />{Number(j.cards_to_approve) > 0 && <div className="mt-0.5 text-xs text-muted">{j.cards_to_approve} card(s) to approve</div>}</TD>
                  <TD className="text-right"><Button asChild size="sm"><Link href={`/jobs/${j.id}/review`}>Create invoice <ArrowRight /></Link></Button></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader title="Active jobs" action={<Link href="/jobs?tab=active" className="text-sm font-semibold text-ink-3 hover:underline">All jobs →</Link>} />
            {!active.data?.length ? (
              <EmptyState icon={Briefcase} title="No active jobs" />
            ) : (
              <Table>
                <THead><tr><TH>Job</TH><TH>Customer</TH><TH>Equipment</TH><TH>Start</TH><TH>Operator</TH><TH className="text-right">Duration</TH><TH>Status</TH></tr></THead>
                <TBody>
                  {active.data.map((j) => (
                    <TR key={j.id}>
                      <TD><Link href={`/jobs/${j.id}`} className="font-semibold hover:underline">{j.job_number}</Link></TD>
                      <TD className="whitespace-normal">{first(j.customers)?.name}<div className="text-xs text-muted">{j.site_name}</div></TD>
                      <TD className="min-w-[140px] whitespace-normal">{[...j.job_equipment].sort((a, b) => a.sort_order - b.sort_order).map((je) => first(je.equipment)?.name).join(", ")}</TD>
                      <TD>{formatDate(j.start_date)}</TD>
                      <TD className="text-muted">{first(j.operators)?.full_name ?? "Dry hire"}</TD>
                      <TD className="text-right tabular">{j.start_date ? `${daysBetween(j.start_date, today) + 1} days` : "—"}</TD>
                      <TD><JobStatusBadge status={j.status} /></TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </Card>
          <Card>
            <CardHeader title="Equipment status" action={<Link href="/equipment" className="text-sm font-semibold text-ink-3 hover:underline">Plant register →</Link>} />
            <CardBody>
              <div className="mb-3 flex h-3 overflow-hidden rounded-full bg-canvas" aria-hidden>
                {(["hired_out", "reserved", "available", "maintenance", "out_of_service"] as EquipmentStatus[]).map((s) => (
                  <div key={s} style={{ width: `${fleet ? (eqCounts[s] / fleet) * 100 : 0}%` }} className={{ hired_out: "bg-brand", reserved: "bg-info", available: "bg-success", maintenance: "bg-warning", out_of_service: "bg-danger" }[s]} />
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {(["available", "hired_out", "maintenance", "reserved", "out_of_service"] as EquipmentStatus[]).map((s) => (
                  <Link key={s} href={`/equipment?status=${s}`} className="rounded-md border border-line px-3 py-2 hover:border-ink-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{EQUIPMENT_STATUS[s].label}</p>
                    <p className="font-display text-2xl font-bold tabular">{eqCounts[s]}</p>
                  </Link>
                ))}
              </div>
            </CardBody>
          </Card>
        </div>
        <Card className="h-fit">
          <CardHeader title="Recent activity" />
          <CardBody className="py-1"><ActivityList logs={(activity.data ?? []) as ActivityLog[]} compact /></CardBody>
        </Card>
      </div>
    </div>
  );
}
