import Link from "next/link";
import type { Metadata } from "next";
import { Briefcase, Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { JobStatusBadge } from "@/components/app/status-badges";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { JOB_STATUS, JOB_STATUSES, type JobStatus } from "@/lib/constants";
import { cn, escapeFilterValue, first } from "@/lib/utils";
import { formatDate, formatTime } from "@/lib/format";

export const metadata: Metadata = { title: "Jobs" };

const TABS: { key: string; label: string; statuses: JobStatus[] | null }[] = [
  { key: "open", label: "Open", statuses: ["draft", "scheduled", "active", "completed", "awaiting_approval", "ready_to_invoice"] },
  { key: "active", label: "Active", statuses: ["active"] },
  { key: "scheduled", label: "Scheduled", statuses: ["scheduled"] },
  { key: "to_invoice", label: "To approve / invoice", statuses: ["completed", "awaiting_approval", "ready_to_invoice"] },
  { key: "invoiced", label: "Invoiced", statuses: ["invoiced"] },
  { key: "draft", label: "Draft", statuses: ["draft"] },
  { key: "cancelled", label: "Cancelled", statuses: ["cancelled"] },
  { key: "all", label: "All", statuses: null },
];

export default async function JobsPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; customer?: string; from?: string; to?: string; status?: string }> }) {
  await requireUser(STAFF);
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0];
  const supabase = await createClient();

  let query = supabase
    .from("jobs")
    .select("id, job_number, status, site_name, start_date, start_time, expected_end_date, purchase_order_number, customers(id, name), operators(full_name), job_equipment(sort_order, equipment(name, asset_number))")
    .order("start_date", { ascending: false, nullsFirst: true })
    .order("created_at", { ascending: false })
    .limit(300);
  if (sp.status && JOB_STATUSES.includes(sp.status as JobStatus)) query = query.eq("status", sp.status as JobStatus);
  else if (tab.statuses) query = query.in("status", tab.statuses);
  if (sp.customer) query = query.eq("customer_id", sp.customer);
  if (sp.from) query = query.gte("start_date", sp.from);
  if (sp.to) query = query.lte("start_date", sp.to);
  const term = escapeFilterValue(sp.q ?? "");
  if (term) query = query.or(`job_number.ilike.%${term}%,site_name.ilike.%${term}%,purchase_order_number.ilike.%${term}%,customer_reference.ilike.%${term}%`);

  const [{ data: jobs }, { data: customers }] = await Promise.all([query, supabase.from("customers").select("id, name").order("name")]);

  return (
    <div>
      <PageHeader title="Jobs" subtitle="Plant hire bookings" actions={<Button asChild><Link href="/jobs/new"><Plus /> New job</Link></Button>} />
      <div className="mb-4 flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/jobs?tab=${t.key}`}
            className={cn("rounded-md border px-3 py-1.5 text-sm font-semibold", t.key === tab.key && !sp.status ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-3 hover:border-ink-3")}
          >
            {t.label}
          </Link>
        ))}
      </div>
      <Card>
        <form className="flex flex-wrap items-end gap-2 border-b border-line p-3 sm:px-5">
          <input type="hidden" name="tab" value={tab.key} />
          <Input name="q" defaultValue={sp.q} placeholder="Job no., site, PO, reference…" className="w-60" />
          <Select name="customer" defaultValue={sp.customer ?? ""} className="w-56">
            <option value="">All customers</option>
            {(customers ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select name="status" defaultValue={sp.status ?? ""} className="w-48">
            <option value="">Any status (tab)</option>
            {JOB_STATUSES.map((s) => <option key={s} value={s}>{JOB_STATUS[s].label}</option>)}
          </Select>
          <label className="flex items-center gap-1 text-xs text-muted">From <Input type="date" name="from" defaultValue={sp.from} className="w-40" /></label>
          <label className="flex items-center gap-1 text-xs text-muted">To <Input type="date" name="to" defaultValue={sp.to} className="w-40" /></label>
          <Button type="submit" variant="dark">Filter</Button>
        </form>
        {!jobs?.length ? (
          <EmptyState icon={Briefcase} title="No jobs match" description="Try another tab or clear the filters." />
        ) : (
          <Table>
            <THead>
              <tr><TH>Job</TH><TH>Customer</TH><TH>Site</TH><TH>Equipment</TH><TH>Operator</TH><TH>Start</TH><TH>Expected end</TH><TH>PO</TH><TH>Status</TH></tr>
            </THead>
            <TBody>
              {jobs.map((j) => (
                <TR key={j.id}>
                  <TD><Link href={`/jobs/${j.id}`} className="font-semibold text-ink hover:underline">{j.job_number}</Link></TD>
                  <TD>{first(j.customers)?.name}</TD>
                  <TD className="max-w-[200px] truncate text-muted">{j.site_name ?? "—"}</TD>
                  <TD className="max-w-[240px] truncate">{[...j.job_equipment].sort((a, b) => a.sort_order - b.sort_order).map((je) => first(je.equipment)?.name).join(", ") || <span className="text-danger">None assigned</span>}</TD>
                  <TD className="text-muted">{first(j.operators)?.full_name ?? "—"}</TD>
                  <TD>{formatDate(j.start_date)} <span className="text-muted">{formatTime(j.start_time)}</span></TD>
                  <TD className="text-muted">{formatDate(j.expected_end_date)}</TD>
                  <TD className="text-muted">{j.purchase_order_number ?? "—"}</TD>
                  <TD><JobStatusBadge status={j.status} /></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
