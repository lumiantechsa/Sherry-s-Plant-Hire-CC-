import Link from "next/link";
import type { Metadata } from "next";
import { ClipboardList, ScanLine } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { JobCardStatusBadge } from "@/components/app/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime, todayISO } from "@/lib/format";
import { cn, first } from "@/lib/utils";

export const metadata: Metadata = { title: "Job cards" };

const TABS = [
  { key: "review", label: "To review", status: ["submitted"] as const },
  { key: "open", label: "In progress", status: ["open"] as const },
  { key: "approved", label: "Approved", status: ["approved"] as const },
  { key: "all", label: "All", status: ["open", "submitted", "approved"] as const },
];

export default async function JobCardsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireUser(STAFF);
  const { tab: tabKey } = await searchParams;
  const tab = TABS.find((t) => t.key === tabKey) ?? TABS[0];
  const supabase = await createClient();
  const [{ data: cards }, ...counts] = await Promise.all([
    supabase
      .from("job_cards")
      .select("id, card_number, work_date, status, locked, total_hours, source, submitted_at, operators(full_name), job_card_signatures(signer_type), jobs(id, job_number, site_name, customers(name))")
      .in("status", [...tab.status])
      .order("work_date", { ascending: false })
      .limit(300),
    ...TABS.slice(0, 2).map((t) => supabase.from("job_cards").select("id", { count: "exact", head: true }).in("status", [...t.status])),
  ]);
  const today = todayISO();

  return (
    <div>
      <PageHeader
        title="Job cards"
        subtitle="Digital job cards captured on site"
        actions={<Button asChild variant="dark"><Link href="/job-cards/import"><ScanLine /> Import paper job card</Link></Button>}
      />
      <div className="mb-4 flex flex-wrap gap-1.5">
        {TABS.map((t, i) => (
          <Link key={t.key} href={`/job-cards?tab=${t.key}`} className={cn("rounded-md border px-3 py-1.5 text-sm font-semibold", t.key === tab.key ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-3 hover:border-ink-3")}>
            {t.label}{i < 2 && ` · ${counts[i].count ?? 0}`}
          </Link>
        ))}
      </div>
      <Card>
        {!cards?.length ? (
          <EmptyState icon={ClipboardList} title={tab.key === "review" ? "Nothing waiting for review" : "No job cards"} description="Submitted job cards appear here for approval." />
        ) : (
          <Table>
            <THead><tr><TH>Card</TH><TH>Date</TH><TH>Job</TH><TH>Customer / site</TH><TH>Operator</TH><TH className="text-right">Hours</TH><TH>Customer signature</TH><TH>Status</TH><TH /></tr></THead>
            <TBody>
              {cards.map((c) => {
                const job = first(c.jobs);
                const signed = c.job_card_signatures.some((s) => s.signer_type === "customer");
                const late = c.status === "open" && c.work_date < today;
                return (
                  <TR key={c.id}>
                    <TD><Link href={`/job-cards/${c.id}`} className="font-semibold hover:underline">{c.card_number}</Link>{c.source === "imported" && <Badge tone="info" className="ml-2" dot={false}>Imported</Badge>}</TD>
                    <TD className={late ? "font-semibold text-danger" : ""}>{formatDate(c.work_date)}{late && " · overdue"}</TD>
                    <TD>{job && <Link href={`/jobs/${job.id}`} className="hover:underline">{job.job_number}</Link>}</TD>
                    <TD className="max-w-[260px] truncate">{first(job?.customers ?? null)?.name} <span className="text-muted">· {job?.site_name}</span></TD>
                    <TD className="text-muted">{first(c.operators)?.full_name ?? "—"}</TD>
                    <TD className="text-right font-semibold tabular">{c.total_hours ?? "—"}</TD>
                    <TD>{signed ? <Badge tone="success">Signed</Badge> : <Badge tone={c.status === "open" ? "neutral" : "warning"}>Missing</Badge>}</TD>
                    <TD><JobCardStatusBadge status={c.status} locked={c.locked} /></TD>
                    <TD className="text-right">
                      {c.status === "submitted" && job && <Button asChild size="sm"><Link href={`/jobs/${job.id}/review`}>Review</Link></Button>}
                      {c.submitted_at && c.status !== "submitted" && <span className="text-xs text-muted">{formatDateTime(c.submitted_at)}</span>}
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
