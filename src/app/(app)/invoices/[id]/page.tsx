import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CheckCircle2, Download, ExternalLink, FileText, Mail, Send, BellRing } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ActionButton } from "@/components/app/action-button";
import { ActivityList, type ActivityLog } from "@/components/app/activity-list";
import { InvoiceStatusBadge, JobCardStatusBadge } from "@/components/app/status-badges";
import { Alert } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { approveInvoice, cancelInvoice, emailInvoice, markInvoiceSent, submitForApproval } from "@/lib/actions/invoices";
import { formatDate, formatDateTime, formatMoney, todayISO } from "@/lib/format";
import { first } from "@/lib/utils";
import { InvoiceEditor } from "./invoice-editor";
import { PaymentDialog } from "./payment-dialog";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("invoices").select("invoice_number").eq("id", id).maybeSingle();
  return { title: data?.invoice_number ?? "Invoice draft" };
}

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ generated?: string }> }) {
  const user = await requireUser(STAFF);
  const [{ id }, { generated }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const { data: inv } = await supabase
    .from("invoices")
    .select("*, invoice_items(*), jobs(id, job_number, status, job_cards(id, card_number, work_date, status, locked, total_hours)), approved_by_profile:profiles!invoices_approved_by_fkey(full_name), created_by_profile:profiles!invoices_created_by_fkey(full_name)")
    .eq("id", id)
    .maybeSingle();
  if (!inv) notFound();
  const [{ data: logs }, { data: emails }] = await Promise.all([
    supabase.from("audit_logs").select("id, occurred_at, actor_name, entity_type, entity_id, entity_label, action, summary, changes").eq("entity_id", id).neq("action", "updated").order("occurred_at", { ascending: false }).limit(30),
    supabase.from("email_logs").select("*").eq("entity_id", id).order("created_at", { ascending: false }),
  ]);

  const job = first(inv.jobs);
  const items = [...inv.invoice_items].sort((a, b) => a.sort_order - b.sort_order);
  const isAdmin = user.role === "admin";
  const editable = ["draft", "awaiting_approval"].includes(inv.status);
  const approved = ["approved", "sent", "paid", "partially_paid", "overdue"].includes(inv.status);
  const balance = Number(inv.total) - Number(inv.amount_paid);

  return (
    <div>
      <PageHeader
        back={{ href: "/invoices", label: "Invoices" }}
        eyebrow={<InvoiceStatusBadge status={inv.status} />}
        title={inv.invoice_number ?? "Invoice draft"}
        subtitle={<>{inv.customer_name}{job && <> · <Link href={`/jobs/${job.id}`} className="hover:underline">{job.job_number}</Link></>}{inv.purchase_order_number && ` · PO ${inv.purchase_order_number}`}</>}
        actions={
          <>
            {editable && isAdmin && (
              <ActionButton variant="success" size="lg" action={approveInvoice.bind(null, id)} confirm={{ title: "Approve this invoice?", description: `An invoice number is assigned and the totals are locked (${formatMoney(inv.total)} incl. VAT). Nothing is emailed unless auto-send is enabled in Settings.`, confirmLabel: "Approve invoice" }}>
                <CheckCircle2 /> Review &amp; Approve Invoice
              </ActionButton>
            )}
            {inv.status === "draft" && !isAdmin && (
              <ActionButton action={submitForApproval.bind(null, id)}><Send /> Submit for approval</ActionButton>
            )}
            <Button asChild variant="outline"><a href={`/api/invoices/${id}/pdf`} target="_blank" rel="noreferrer"><FileText /> {approved ? "View PDF" : "Preview PDF"}</a></Button>
            {approved && <Button asChild variant="outline"><a href={`/api/invoices/${id}/pdf?download=1`}><Download /> Download</a></Button>}
            {approved && isAdmin && (
              <ActionButton variant="dark" action={emailInvoice.bind(null, id, false)} confirm={{ title: "Email invoice to customer?", description: `Sends the PDF to ${inv.billing_email ?? "the customer's billing email"}.`, confirmLabel: "Send email" }}>
                <Mail /> Email invoice
              </ActionButton>
            )}
            {approved && isAdmin && inv.status !== "paid" && (
              <>
                {inv.status === "approved" && <ActionButton variant="outline" action={markInvoiceSent.bind(null, id)}><Send /> Mark as sent</ActionButton>}
                <PaymentDialog invoiceId={id} total={Number(inv.total)} paid={Number(inv.amount_paid)} today={todayISO()} />
                {["sent", "overdue", "partially_paid"].includes(inv.status) && (
                  <ActionButton variant="outline" action={emailInvoice.bind(null, id, true)} confirm={{ title: "Send payment reminder?", confirmLabel: "Send reminder" }}><BellRing /> Reminder</ActionButton>
                )}
              </>
            )}
            {inv.status !== "cancelled" && Number(inv.amount_paid) === 0 && (editable || isAdmin) && (
              <ActionButton variant="danger-outline" action={cancelInvoice.bind(null, id)} confirm={{ title: "Cancel invoice?", description: "The job returns to “Ready to invoice” and can be invoiced again.", confirmLabel: "Cancel invoice" }} reason={{ label: "Reason", required: true }}>
                Cancel
              </ActionButton>
            )}
          </>
        }
      />

      {generated && editable && (
        <Alert tone="success" className="mb-4" title="Invoice draft generated from the job cards">
          All hours, rates and charges were pulled in automatically. {isAdmin ? "Review the lines and click “Review & Approve Invoice”." : "Review the lines and submit it to management for approval."}
        </Alert>
      )}
      {inv.status === "awaiting_approval" && !generated && <Alert tone="warning" className="mb-4" title="Awaiting management approval">Submitted {formatDateTime(inv.submitted_for_approval_at)}.</Alert>}
      {inv.status === "cancelled" && <Alert tone="danger" className="mb-4" title="Cancelled">{inv.cancelled_reason}</Alert>}

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          {editable ? (
            <InvoiceEditor
              invoice={{ ...inv, vat_rate: Number(inv.vat_rate) }}
              lines={items.map((l) => ({ id: l.id, line_type: l.line_type, description: l.description, quantity: Number(l.quantity), unit: l.unit, unit_price: Number(l.unit_price) }))}
            />
          ) : (
            <Card>
              <CardBody className="grid gap-5 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Bill to</p>
                  <p className="font-semibold">{inv.customer_name}</p>
                  {inv.contact_person && <p className="text-sm">Attn: {inv.contact_person}</p>}
                  <p className="whitespace-pre-line text-sm text-ink-2">{inv.billing_address}</p>
                  {inv.customer_vat_number && <p className="text-sm text-muted">VAT {inv.customer_vat_number}</p>}
                </div>
                <div className="text-sm">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Site & hire period</p>
                  <p className="font-semibold">{inv.site_name}</p>
                  <p className="text-ink-2">{inv.site_address}</p>
                  <p className="text-muted">{formatDate(inv.hire_period_start)} – {formatDate(inv.hire_period_end)}</p>
                </div>
                {inv.description && <p className="text-sm sm:col-span-2">{inv.description}</p>}
              </CardBody>
              <div className="overflow-x-auto border-t border-line">
                <table className="w-full text-sm">
                  <thead className="bg-canvas/70 text-[11px] uppercase tracking-wider text-muted">
                    <tr><th className="px-5 py-2 text-left">Description</th><th className="px-3 py-2 text-right">Qty</th><th className="px-3 py-2 text-left">Unit</th><th className="px-3 py-2 text-right">Rate</th><th className="px-5 py-2 text-right">Amount</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {items.map((l) => (
                      <tr key={l.id}>
                        <td className="px-5 py-2">{l.description}</td>
                        <td className="px-3 py-2 text-right tabular">{Number(l.quantity)}</td>
                        <td className="px-3 py-2 text-muted">{l.unit}</td>
                        <td className="px-3 py-2 text-right tabular">{formatMoney(l.unit_price)}</td>
                        <td className="px-5 py-2 text-right font-semibold tabular">{formatMoney(l.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="ml-auto w-72 space-y-1 border-t border-line px-5 py-3 text-sm">
                <div className="flex justify-between"><span className="text-muted">Subtotal</span><span className="tabular">{formatMoney(inv.subtotal)}</span></div>
                <div className="flex justify-between"><span className="text-muted">VAT ({Number(inv.vat_rate)}%)</span><span className="tabular">{formatMoney(inv.vat_amount)}</span></div>
                <div className="flex justify-between font-display text-xl font-bold"><span>Total</span><span className="tabular">{formatMoney(inv.total)}</span></div>
                {Number(inv.amount_paid) > 0 && <div className="flex justify-between text-success"><span>Paid</span><span className="tabular">-{formatMoney(inv.amount_paid)}</span></div>}
                {approved && <div className="flex justify-between font-semibold"><span>Balance</span><span className="tabular">{formatMoney(balance)}</span></div>}
              </div>
            </Card>
          )}
          <Card>
            <CardHeader title="Activity history" />
            <CardBody className="py-2"><ActivityList logs={(logs ?? []) as ActivityLog[]} /></CardBody>
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader title="Summary" />
            <CardBody className="space-y-2 text-sm">
              <Info label="Invoice date" value={formatDate(inv.invoice_date)} />
              <Info label="Due date" value={formatDate(inv.due_date)} />
              <Info label="Total" value={<span className="font-display text-lg font-bold">{formatMoney(inv.total)}</span>} />
              {approved && <Info label="Balance" value={formatMoney(balance)} />}
              <Info label="Generated by" value={first(inv.created_by_profile)?.full_name ?? "—"} />
              {inv.approved_at && <Info label="Approved" value={`${formatDateTime(inv.approved_at)} · ${first(inv.approved_by_profile)?.full_name ?? ""}`} />}
              {inv.sent_at && <Info label="Sent" value={formatDateTime(inv.sent_at)} />}
              {inv.paid_at && <Info label="Paid" value={formatDate(inv.paid_at)} />}
              <Info label="Accounting export" value={inv.accounting_exported_at ? `${formatDate(inv.accounting_exported_at)}${inv.accounting_reference ? ` (${inv.accounting_reference})` : ""}` : "Not yet exported"} />
            </CardBody>
          </Card>
          {job && (
            <Card>
              <CardHeader title="Linked job & job cards" />
              <CardBody className="space-y-2 text-sm">
                <Link href={`/jobs/${job.id}`} className="flex items-center gap-1 font-semibold hover:underline">{job.job_number} <ExternalLink className="h-3.5 w-3.5" /></Link>
                <ul className="divide-y divide-line">
                  {[...job.job_cards].sort((a, b) => a.work_date.localeCompare(b.work_date)).map((c) => (
                    <li key={c.id} className="flex items-center justify-between py-1.5">
                      <Link href={`/job-cards/${c.id}`} className="hover:underline">{c.card_number} <span className="text-muted">· {formatDate(c.work_date)} · {c.total_hours ?? "—"} h</span></Link>
                      <JobCardStatusBadge status={c.status} locked={c.locked} />
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title="Emails" />
            <CardBody className="py-2">
              {!emails?.length ? (
                <p className="py-1 text-sm text-muted">Not emailed yet.</p>
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {emails.map((m) => (
                    <li key={m.id} className="py-2">
                      <p className="font-medium">{m.email_type === "invoice_reminder" ? "Reminder" : "Invoice"} → {m.recipient}</p>
                      <p className="text-xs text-muted">{formatDateTime(m.created_at)} · <span className={m.status === "failed" ? "font-semibold text-danger" : m.status === "sent" ? "text-success" : ""}>{m.status}</span>{m.error && ` — ${m.error}`}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="flex justify-between gap-3"><span className="shrink-0 text-muted">{label}</span><span className="text-right font-medium">{value}</span></div>;
}
