import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Mail, Pencil, Phone, Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { InvoiceStatusBadge, JobCardStatusBadge, JobStatusBadge } from "@/components/app/status-badges";
import { ActionButton } from "@/components/app/action-button";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { setCustomerActive } from "@/lib/actions/customers";
import { formatDate, formatMoney } from "@/lib/format";
import { first } from "@/lib/utils";
import { SiteManager } from "./site-manager";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("customers").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Customer" };
}

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(STAFF);
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: c }, { data: sites }, { data: jobs }, { data: invoices }, { data: summary }, { data: rates }, { data: cards }] = await Promise.all([
    supabase.from("customers").select("*").eq("id", id).maybeSingle(),
    supabase.from("customer_sites").select("*").eq("customer_id", id).order("is_active", { ascending: false }).order("name"),
    supabase
      .from("jobs")
      .select("id, job_number, status, site_name, start_date, actual_completion_date, purchase_order_number, job_equipment(equipment(id, name, asset_number))")
      .eq("customer_id", id)
      .order("start_date", { ascending: false, nullsFirst: true }),
    supabase.from("invoices").select("id, invoice_number, status, invoice_date, due_date, total, amount_paid, jobs(job_number)").eq("customer_id", id).order("created_at", { ascending: false }),
    supabase.from("customer_summary").select("*").eq("id", id).maybeSingle(),
    supabase.from("equipment_rates").select("*, equipment(name, asset_number, hourly_rate, daily_rate)").eq("customer_id", id),
    supabase.from("job_cards").select("id, card_number, work_date, status, locked, total_hours, jobs!inner(job_number, customer_id)").eq("jobs.customer_id", id).order("work_date", { ascending: false }).limit(10),
  ]);
  if (!c) notFound();

  const current = (jobs ?? []).filter((j) => ["draft", "scheduled", "active"].includes(j.status));
  const past = (jobs ?? []).filter((j) => !["draft", "scheduled", "active"].includes(j.status));
  const hired = new Map<string, { id: string; name: string; asset: string; count: number }>();
  for (const j of jobs ?? []) {
    if (j.status === "cancelled") continue;
    for (const je of j.job_equipment ?? []) {
      const e = first(je.equipment);
      if (!e) continue;
      const h = hired.get(e.id) ?? { id: e.id, name: e.name, asset: e.asset_number, count: 0 };
      h.count += 1;
      hired.set(e.id, h);
    }
  }
  const isAdmin = user.role === "admin";

  return (
    <div>
      <PageHeader
        back={{ href: "/customers", label: "Customers" }}
        title={c.name}
        subtitle={[c.contact_person, c.vat_number && `VAT ${c.vat_number}`].filter(Boolean).join(" · ") || undefined}
        eyebrow={!c.is_active ? <Badge tone="neutral">Archived</Badge> : undefined}
        actions={
          <>
            <Button asChild>
              <Link href={`/jobs/new?customer=${c.id}`}><Plus /> New job</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/customers/${c.id}/edit`}><Pencil /> Edit</Link>
            </Button>
            <ActionButton
              variant={c.is_active ? "danger-outline" : "outline"}
              action={setCustomerActive.bind(null, c.id, !c.is_active)}
              confirm={c.is_active ? { title: "Archive customer?", description: "Archived customers are hidden from new job bookings. History is kept.", confirmLabel: "Archive" } : undefined}
            >
              {c.is_active ? "Archive" : "Re-activate"}
            </ActionButton>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Current jobs" value={summary?.active_jobs ?? 0} />
        <StatCard label="Total jobs" value={summary?.total_jobs ?? 0} />
        {isAdmin ? (
          <>
            <StatCard label="Total historical spend" value={formatMoney(summary?.total_invoiced)} />
            <StatCard label="Outstanding" value={formatMoney(summary?.outstanding)} highlight={Number(summary?.outstanding) > 0} />
          </>
        ) : (
          <>
            <StatCard label="Invoices" value={invoices?.length ?? 0} />
            <StatCard label="Sites" value={sites?.length ?? 0} />
          </>
        )}
      </div>

      <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader title="Details" />
            <CardBody className="space-y-3 text-sm">
              {c.phone && <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-muted" /><a href={`tel:${c.phone}`} className="hover:underline">{c.phone}</a></p>}
              {c.email && <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-muted" /><a href={`mailto:${c.email}`} className="hover:underline">{c.email}</a></p>}
              <Detail label="Billing email" value={c.billing_email} />
              <Detail label="Address" value={c.address} />
              <Detail label="Billing address" value={c.billing_address} />
              <Detail label="Company reg." value={c.registration_number} />
              <Detail label="Payment terms" value={c.payment_terms_days != null ? `${c.payment_terms_days} days` : "Company default"} />
              <Detail label="Default transport" value={c.default_transport_rate != null ? formatMoney(c.default_transport_rate) : null} />
              {c.notes && <div className="rounded-md bg-brand-50 px-3 py-2 text-ink-2">{c.notes}</div>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Sites & delivery addresses" />
            <CardBody className="py-1">
              <SiteManager customerId={c.id} sites={sites ?? []} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Equipment previously hired" />
            <CardBody className="py-2">
              {hired.size === 0 ? (
                <p className="py-2 text-sm text-muted">No hires yet.</p>
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {[...hired.values()].sort((a, b) => b.count - a.count).map((h) => (
                    <li key={h.id} className="flex justify-between py-2">
                      <Link href={`/equipment/${h.id}`} className="hover:underline">{h.name} <span className="text-muted">({h.asset})</span></Link>
                      <span className="text-muted tabular">{h.count}×</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
          {rates && rates.length > 0 && (
            <Card>
              <CardHeader title="Negotiated rates" />
              <CardBody className="py-2">
                <ul className="divide-y divide-line text-sm">
                  {rates.map((r) => {
                    const e = first(r.equipment);
                    return (
                      <li key={r.id} className="py-2">
                        <p className="font-semibold">{e?.name}</p>
                        <p className="text-muted">
                          {[r.hourly_rate != null && `${formatMoney(r.hourly_rate)}/hr`, r.daily_rate != null && `${formatMoney(r.daily_rate)}/day`, r.weekly_rate != null && `${formatMoney(r.weekly_rate)}/wk`].filter(Boolean).join(" · ")}
                          {r.notes && ` — ${r.notes}`}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </CardBody>
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <JobsTable title="Current jobs" jobs={current} empty="No current jobs." />
          <JobsTable title="Past jobs" jobs={past} empty="No completed jobs yet." />
          <Card>
            <CardHeader title="Invoices" />
            {!invoices?.length ? (
              <CardBody><p className="text-sm text-muted">No invoices yet.</p></CardBody>
            ) : (
              <Table>
                <THead><tr><TH>Invoice</TH><TH>Job</TH><TH>Date</TH><TH>Due</TH><TH>Status</TH><TH className="text-right">Total</TH><TH className="text-right">Balance</TH></tr></THead>
                <TBody>
                  {invoices.map((i) => (
                    <TR key={i.id}>
                      <TD><Link href={`/invoices/${i.id}`} className="font-semibold hover:underline">{i.invoice_number ?? "Draft"}</Link></TD>
                      <TD className="text-muted">{first(i.jobs)?.job_number}</TD>
                      <TD>{formatDate(i.invoice_date)}</TD>
                      <TD>{formatDate(i.due_date)}</TD>
                      <TD><InvoiceStatusBadge status={i.status} /></TD>
                      <TD className="text-right tabular">{formatMoney(i.total)}</TD>
                      <TD className="text-right tabular">{i.status === "cancelled" ? "—" : formatMoney(Number(i.total) - Number(i.amount_paid))}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </Card>
          <Card>
            <CardHeader title="Recent job cards" />
            {!cards?.length ? (
              <CardBody><p className="text-sm text-muted">No job cards yet.</p></CardBody>
            ) : (
              <Table>
                <THead><tr><TH>Card</TH><TH>Job</TH><TH>Date</TH><TH className="text-right">Hours</TH><TH>Status</TH></tr></THead>
                <TBody>
                  {cards.map((jc) => (
                    <TR key={jc.id}>
                      <TD><Link href={`/job-cards/${jc.id}`} className="font-semibold hover:underline">{jc.card_number}</Link></TD>
                      <TD className="text-muted">{first(jc.jobs)?.job_number}</TD>
                      <TD>{formatDate(jc.work_date)}</TD>
                      <TD className="text-right tabular">{jc.total_hours ?? "—"}</TD>
                      <TD><JobCardStatusBadge status={jc.status} locked={jc.locked} /></TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{label}</p>
      <p className="whitespace-pre-line text-ink">{value}</p>
    </div>
  );
}

type JobRow = {
  id: string;
  job_number: string | null;
  status: Parameters<typeof JobStatusBadge>[0]["status"];
  site_name: string | null;
  start_date: string | null;
  actual_completion_date: string | null;
  purchase_order_number: string | null;
  job_equipment: { equipment: { name: string } | { name: string }[] | null }[];
};

function JobsTable({ title, jobs, empty }: { title: string; jobs: JobRow[]; empty: string }) {
  return (
    <Card>
      <CardHeader title={title} />
      {jobs.length === 0 ? (
        <CardBody><p className="text-sm text-muted">{empty}</p></CardBody>
      ) : (
        <Table>
          <THead><tr><TH>Job</TH><TH>Site</TH><TH>Equipment</TH><TH>Start</TH><TH>Completed</TH><TH>PO</TH><TH>Status</TH></tr></THead>
          <TBody>
            {jobs.map((j) => (
              <TR key={j.id}>
                <TD><Link href={`/jobs/${j.id}`} className="font-semibold hover:underline">{j.job_number}</Link></TD>
                <TD className="max-w-[200px] truncate">{j.site_name ?? "—"}</TD>
                <TD className="max-w-[220px] truncate text-muted">{j.job_equipment.map((je) => first(je.equipment)?.name).filter(Boolean).join(", ") || "—"}</TD>
                <TD>{formatDate(j.start_date)}</TD>
                <TD>{formatDate(j.actual_completion_date)}</TD>
                <TD className="text-muted">{j.purchase_order_number ?? "—"}</TD>
                <TD><JobStatusBadge status={j.status} /></TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
