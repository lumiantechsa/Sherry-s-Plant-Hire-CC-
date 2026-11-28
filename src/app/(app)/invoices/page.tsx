import Link from "next/link";
import type { Metadata } from "next";
import { Download, FileText } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { InvoiceStatusBadge } from "@/components/app/status-badges";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { invoiceQuery, type InvoiceFilters } from "@/lib/invoice-filters";
import { INVOICE_STATUS, INVOICE_STATUSES } from "@/lib/constants";
import { formatDate, formatMoney, todayISO } from "@/lib/format";
import { cn, first } from "@/lib/utils";

export const metadata: Metadata = { title: "Invoices" };

interface Row {
  id: string; invoice_number: string | null; status: keyof typeof INVOICE_STATUS; invoice_date: string; due_date: string | null; customer_name: string;
  total: number; amount_paid: number; purchase_order_number: string | null; accounting_exported_at: string | null;
  jobs: { id: string; job_number: string | null } | { id: string; job_number: string | null }[] | null;
}

const QUICK = [
  { key: "", label: "All" },
  { key: "unapproved", label: "Drafts & awaiting approval" },
  { key: "outstanding", label: "Outstanding" },
  { key: "overdue", label: "Overdue" },
  { key: "paid", label: "Paid" },
];

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<InvoiceFilters> }) {
  const user = await requireUser(STAFF);
  const f = await searchParams;
  const supabase = await createClient();
  const [{ data }, { data: customers }] = await Promise.all([
    invoiceQuery(supabase, f, "id, invoice_number, status, invoice_date, due_date, customer_name, total, amount_paid, purchase_order_number, accounting_exported_at, jobs(id, job_number)"),
    supabase.from("customers").select("id, name").order("name"),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const live = rows.filter((r) => r.status !== "cancelled");
  const totals = { total: live.reduce((s, r) => s + Number(r.total), 0), balance: live.filter((r) => r.invoice_number).reduce((s, r) => s + Number(r.total) - Number(r.amount_paid), 0) };
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  const today = todayISO();

  return (
    <div>
      <PageHeader
        title="Invoices"
        subtitle={`${rows.length} invoices · ${formatMoney(totals.total)} invoiced${user.role === "admin" ? ` · ${formatMoney(totals.balance)} outstanding` : ""}`}
        actions={<Button asChild variant="dark"><Link href={`/invoices/export${qs ? `?${qs}` : ""}`}><Download /> Export for accounting</Link></Button>}
      />
      <div className="mb-4 flex flex-wrap gap-1.5">
        {QUICK.map((t) => (
          <Link key={t.key} href={t.key ? `/invoices?status=${t.key}` : "/invoices"} className={cn("rounded-md border px-3 py-1.5 text-sm font-semibold", (f.status ?? "") === t.key ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-3 hover:border-ink-3")}>
            {t.label}
          </Link>
        ))}
      </div>
      <Card>
        <form className="flex flex-wrap items-end gap-2 border-b border-line p-3 sm:px-5">
          <Input name="q" defaultValue={f.q} placeholder="Invoice no., customer, PO, site…" className="w-56" />
          <Select name="customer" defaultValue={f.customer ?? ""} className="w-52">
            <option value="">All customers</option>
            {(customers ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select name="status" defaultValue={f.status ?? ""} className="w-44">
            <option value="">Any status</option>
            <option value="outstanding">Outstanding</option>
            <option value="unapproved">Not yet approved</option>
            {INVOICE_STATUSES.map((s) => <option key={s} value={s}>{INVOICE_STATUS[s].label}</option>)}
          </Select>
          <label className="flex items-center gap-1 text-xs text-muted">From <Input type="date" name="from" defaultValue={f.from} className="w-36" /></label>
          <label className="flex items-center gap-1 text-xs text-muted">To <Input type="date" name="to" defaultValue={f.to} className="w-36" /></label>
          <Input type="number" name="min" defaultValue={f.min} placeholder="Min R" className="w-24" min={0} />
          <Input type="number" name="max" defaultValue={f.max} placeholder="Max R" className="w-24" min={0} />
          <Button type="submit" variant="dark">Filter</Button>
          {qs && <Button asChild variant="ghost"><Link href="/invoices">Clear</Link></Button>}
        </form>
        {!rows.length ? (
          <EmptyState icon={FileText} title="No invoices" description="Invoices are generated from completed job cards — see “Awaiting invoice” on the dashboard." />
        ) : (
          <Table>
            <THead>
              <tr><TH>Invoice</TH><TH>Customer</TH><TH>Job</TH><TH>PO</TH><TH>Date</TH><TH>Due</TH><TH>Status</TH><TH className="text-right">Total</TH><TH className="text-right">Balance</TH><TH>Exported</TH></tr>
            </THead>
            <TBody>
              {rows.map((r) => {
                const job = first(r.jobs);
                const overdue = r.due_date && r.due_date < today && ["approved", "sent", "partially_paid", "overdue"].includes(r.status);
                return (
                  <TR key={r.id}>
                    <TD><Link href={`/invoices/${r.id}`} className="font-semibold text-ink hover:underline">{r.invoice_number ?? <span className="italic text-muted">Draft</span>}</Link></TD>
                    <TD>{r.customer_name}</TD>
                    <TD>{job && <Link href={`/jobs/${job.id}`} className="text-muted hover:underline">{job.job_number}</Link>}</TD>
                    <TD className="text-muted">{r.purchase_order_number ?? "—"}</TD>
                    <TD>{formatDate(r.invoice_date)}</TD>
                    <TD className={overdue ? "font-semibold text-danger" : ""}>{formatDate(r.due_date)}</TD>
                    <TD><InvoiceStatusBadge status={r.status} /></TD>
                    <TD className="text-right font-semibold tabular">{formatMoney(r.total)}</TD>
                    <TD className="text-right tabular">{r.invoice_number && r.status !== "cancelled" ? formatMoney(Number(r.total) - Number(r.amount_paid)) : "—"}</TD>
                    <TD className="text-xs text-muted">{r.accounting_exported_at ? formatDate(r.accounting_exported_at) : "—"}</TD>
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
