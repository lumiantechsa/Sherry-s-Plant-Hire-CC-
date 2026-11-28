import Link from "next/link";
import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireUser, ADMIN } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { escapeFilterValue } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Audit log" };

const ENTITIES = ["job", "job_equipment", "job_card", "job_card_entry", "job_card_signature", "invoice", "invoice_item", "customer", "customer_site", "equipment", "equipment_rate", "operator", "user", "settings"];
const ACTIONS = ["created", "updated", "deleted", "status_changed", "rate_changed", "hours_changed", "approved", "generated", "sent", "emailed", "payment_recorded", "cancelled", "returned", "override", "relocked", "signature_cleared", "pdf_exported"];
const PAGE = 50;

const tone = (a: string) =>
  a === "override" || a === "deleted" || a === "cancelled" ? "danger" : a === "rate_changed" || a === "hours_changed" || a === "returned" ? "warning" : a === "approved" || a === "payment_recorded" ? "success" : a === "created" || a === "generated" ? "info" : "neutral";

function fmt(v: unknown) {
  if (v === null || v === undefined) return "∅";
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > 60 ? `${s.slice(0, 60)}…` : s;
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ entity?: string; action?: string; q?: string; from?: string; to?: string; page?: string }> }) {
  await requireUser(ADMIN);
  const sp = await searchParams;
  const page = Math.max(0, Number(sp.page ?? 0) || 0);
  const supabase = await createClient();
  let q = supabase.from("audit_logs").select("*", { count: "exact" }).order("occurred_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
  if (sp.entity && ENTITIES.includes(sp.entity)) q = q.eq("entity_type", sp.entity);
  if (sp.action && ACTIONS.includes(sp.action)) q = q.eq("action", sp.action);
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) q = q.gte("occurred_at", `${sp.from}T00:00:00+02:00`);
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) q = q.lte("occurred_at", `${sp.to}T23:59:59+02:00`);
  const term = escapeFilterValue(sp.q ?? "");
  if (term) q = q.or(`summary.ilike.%${term}%,actor_name.ilike.%${term}%,entity_label.ilike.%${term}%`);
  const { data: logs, count } = await q;
  const params = (p: number) => new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([k, v]) => v && k !== "page")), page: String(p) }).toString();

  return (
    <div>
      <PageHeader title="Audit log" subtitle={`${count ?? 0} recorded actions — who did what, and when`} />
      <Card>
        <form className="flex flex-wrap items-end gap-2 border-b border-line p-3 sm:px-5">
          <Input name="q" defaultValue={sp.q} placeholder="Search person, record, description…" className="w-64" />
          <Select name="entity" defaultValue={sp.entity ?? ""} className="w-44">
            <option value="">All records</option>
            {ENTITIES.map((e) => <option key={e} value={e}>{e.replace(/_/g, " ")}</option>)}
          </Select>
          <Select name="action" defaultValue={sp.action ?? ""} className="w-44">
            <option value="">All actions</option>
            {ACTIONS.map((a) => <option key={a} value={a}>{a.replace(/_/g, " ")}</option>)}
          </Select>
          <Input type="date" name="from" defaultValue={sp.from} className="w-40" aria-label="From" />
          <Input type="date" name="to" defaultValue={sp.to} className="w-40" aria-label="To" />
          <Button type="submit" variant="dark">Filter</Button>
        </form>
        <Table>
          <THead><tr><TH>When</TH><TH>Who</TH><TH>Action</TH><TH>Description</TH><TH>Changes</TH></tr></THead>
          <TBody>
            {(logs ?? []).map((l) => {
              const changes = l.action !== "deleted" && l.changes && typeof l.changes === "object" ? Object.entries(l.changes as Record<string, { from: unknown; to: unknown }>).slice(0, 6) : [];
              return (
                <TR key={l.id}>
                  <TD className="text-muted">{formatDateTime(l.occurred_at)}</TD>
                  <TD className="font-medium">{l.actor_name ?? "System"}</TD>
                  <TD><Badge tone={tone(l.action)} dot={false}>{l.action.replace(/_/g, " ")}</Badge>{l.is_sensitive && <Badge className="ml-1" dot={false}>sensitive</Badge>}</TD>
                  <TD className="min-w-[280px] whitespace-normal">{l.summary}</TD>
                  <TD className="min-w-[240px] whitespace-normal text-xs text-muted">
                    {changes.map(([k, v]) => (
                      <div key={k}><span className="font-semibold text-ink-3">{k}</span>: {fmt(v?.from)} → <span className="text-ink">{fmt(v?.to)}</span></div>
                    ))}
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
        <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm">
          <span className="text-muted">Page {page + 1} of {Math.max(1, Math.ceil((count ?? 0) / PAGE))}</span>
          <div className="flex gap-2">
            {page > 0 && <Button asChild variant="outline" size="sm"><Link href={`/audit?${params(page - 1)}`}>Previous</Link></Button>}
            {(page + 1) * PAGE < (count ?? 0) && <Button asChild variant="outline" size="sm"><Link href={`/audit?${params(page + 1)}`}>Next</Link></Button>}
          </div>
        </div>
      </Card>
    </div>
  );
}
