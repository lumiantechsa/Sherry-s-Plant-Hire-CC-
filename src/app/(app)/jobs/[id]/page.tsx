import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Check, ClipboardCheck, FileText, Mail, Pencil, Phone, Play, CheckCircle2, CalendarCheck } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ActionButton } from "@/components/app/action-button";
import { ActivityList, type ActivityLog } from "@/components/app/activity-list";
import { InvoiceStatusBadge, JobCardStatusBadge, JobStatusBadge } from "@/components/app/status-badges";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sendJobConfirmation, transitionJob } from "@/lib/actions/jobs";
import { HIRE_TYPES, RATE_TYPE, type HireType, type JobStatus } from "@/lib/constants";
import { formatDate, formatDateTime, formatMoney, formatTime, todayISO } from "@/lib/format";
import { cn, first } from "@/lib/utils";
import { OpenCardControl } from "./job-actions";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("jobs").select("job_number").eq("id", id).maybeSingle();
  return { title: data?.job_number ?? "Job" };
}

const STEPS: { label: string; reached: JobStatus[] }[] = [
  { label: "Booked", reached: ["draft", "scheduled", "active", "completed", "awaiting_approval", "ready_to_invoice", "invoiced"] },
  { label: "Scheduled", reached: ["scheduled", "active", "completed", "awaiting_approval", "ready_to_invoice", "invoiced"] },
  { label: "On site", reached: ["active", "completed", "awaiting_approval", "ready_to_invoice", "invoiced"] },
  { label: "Job card submitted", reached: ["awaiting_approval", "ready_to_invoice", "invoiced"] },
  { label: "Approved", reached: ["ready_to_invoice", "invoiced"] },
  { label: "Invoiced", reached: ["invoiced"] },
];

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(STAFF);
  const { id } = await params;
  const supabase = await createClient();
  const { data: job } = await supabase
    .from("jobs")
    .select(
      `*, customers(id, name, email, phone), operators(full_name, phone), created_by_profile:profiles!jobs_created_by_fkey(full_name),
       job_equipment(id, rate_type, rate, minimum_hours, sort_order, equipment(id, name, asset_number, status), operators(full_name)),
       job_cards(id, card_number, work_date, status, locked, total_hours, submitted_at, operators(full_name), job_card_signatures(signer_type)),
       invoices(id, invoice_number, status, total, invoice_date)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!job) notFound();

  const cardIds = job.job_cards.map((c) => c.id);
  const invoiceIds = job.invoices.map((i) => i.id);
  const [{ data: logs }, { data: emails }] = await Promise.all([
    supabase
      .from("audit_logs")
      .select("id, occurred_at, actor_name, entity_type, entity_id, entity_label, action, summary, changes")
      .in("entity_id", [id, ...cardIds, ...invoiceIds])
      .in("action", ["created", "status_changed", "generated", "approved", "sent", "payment_recorded", "cancelled", "returned", "override", "rate_changed", "hours_changed", "emailed"])
      .order("occurred_at", { ascending: false })
      .limit(40),
    supabase.from("email_logs").select("id, email_type, recipient, status, created_at, error").eq("entity_id", id).order("created_at", { ascending: false }),
  ]);

  const customer = first(job.customers);
  const status = job.status;
  const liveInvoice = job.invoices.find((i) => i.status !== "cancelled");
  const equipment = [...job.job_equipment].sort((a, b) => a.sort_order - b.sort_order);
  const cards = [...job.job_cards].sort((a, b) => b.work_date.localeCompare(a.work_date));
  const canInvoice = ["completed", "awaiting_approval", "ready_to_invoice"].includes(status) && !liveInvoice;
  const editable = !["invoiced", "cancelled"].includes(status);

  return (
    <div>
      <PageHeader
        back={{ href: "/jobs", label: "Jobs" }}
        eyebrow={<JobStatusBadge status={status} />}
        title={job.job_number}
        subtitle={<>{customer && <Link href={`/customers/${customer.id}`} className="font-semibold text-ink hover:underline">{customer.name}</Link>}{job.site_name && <> · {job.site_name}</>}</>}
        actions={
          <>
            {canInvoice && (
              <Button asChild size="lg"><Link href={`/jobs/${id}/review`}><FileText /> Review &amp; create invoice</Link></Button>
            )}
            {liveInvoice && <Button asChild variant="dark"><Link href={`/invoices/${liveInvoice.id}`}><FileText /> View invoice</Link></Button>}
            {status === "draft" && (
              <ActionButton action={transitionJob.bind(null, id, "schedule")}><CalendarCheck /> Confirm &amp; schedule</ActionButton>
            )}
            {status === "scheduled" && (
              <ActionButton variant="dark" action={transitionJob.bind(null, id, "start")} confirm={{ title: "Start this job?", description: "Equipment will be marked as hired out.", confirmLabel: "Start job" }}>
                <Play /> Start job
              </ActionButton>
            )}
            {["scheduled", "active"].includes(status) && (
              <ActionButton variant="outline" action={transitionJob.bind(null, id, "complete")} confirm={{ title: "Mark job complete?", description: "Equipment is returned to the yard. Submitted job cards move to approval.", confirmLabel: "Mark complete" }}>
                <CheckCircle2 /> Mark complete
              </ActionButton>
            )}
            {["scheduled", "active", "draft"].includes(status) && (
              <ActionButton variant="outline" action={sendJobConfirmation.bind(null, id)}><Mail /> Email confirmation</ActionButton>
            )}
            {editable && <Button asChild variant="outline"><Link href={`/jobs/${id}/edit`}><Pencil /> Edit</Link></Button>}
            {["draft", "scheduled", "active"].includes(status) && (
              <ActionButton variant="danger-outline" action={transitionJob.bind(null, id, "cancel")} confirm={{ title: "Cancel this job?", confirmLabel: "Cancel job" }} reason={{ label: "Reason", required: true }}>
                Cancel
              </ActionButton>
            )}
            {status === "cancelled" && <ActionButton variant="outline" action={transitionJob.bind(null, id, "reopen")}>Re-open as draft</ActionButton>}
          </>
        }
      />

      {status !== "cancelled" ? (
        <Card className="mb-5 px-4 py-3 sm:px-5">
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-2">
            {STEPS.map((s, i) => {
              const reached = s.reached.includes(status);
              const current = reached && (i === STEPS.length - 1 || !STEPS[i + 1].reached.includes(status));
              return (
                <li key={s.label} className="flex items-center gap-2">
                  <span className={cn("flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold", reached ? "bg-ink text-brand" : "border border-line-strong text-muted", current && "ring-2 ring-brand ring-offset-1")}>
                    {reached ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <span className={cn("text-sm", reached ? "font-semibold text-ink" : "text-muted")}>{s.label}</span>
                  {i < STEPS.length - 1 && <span className={cn("mx-1 hidden h-0.5 w-8 sm:block", STEPS[i + 1].reached.includes(status) ? "bg-ink" : "bg-line")} />}
                </li>
              );
            })}
          </ol>
        </Card>
      ) : (
        <Card className="mb-5 border-danger/30 bg-danger-50 px-5 py-3 text-sm text-danger">Cancelled: {job.cancelled_reason}</Card>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader title="Equipment & agreed rates" />
            {!equipment.length ? (
              <CardBody><p className="text-sm text-danger">No equipment assigned. <Link href={`/jobs/${id}/edit`} className="underline">Add equipment</Link>.</p></CardBody>
            ) : (
              <Table>
                <THead><tr><TH>Machine</TH><TH>Operator</TH><TH>Rate</TH><TH className="text-right">Min. hrs/day</TH></tr></THead>
                <TBody>
                  {equipment.map((je) => {
                    const e = first(je.equipment);
                    return (
                      <TR key={je.id}>
                        <TD><Link href={`/equipment/${e?.id}`} className="font-semibold hover:underline">{e?.name}</Link> <span className="text-xs text-muted">{e?.asset_number}</span></TD>
                        <TD className="text-muted">{first(je.operators)?.full_name ?? first(job.operators)?.full_name ?? "—"}</TD>
                        <TD className="tabular">{formatMoney(je.rate)} <span className="text-muted">{RATE_TYPE[je.rate_type].label.toLowerCase()}</span></TD>
                        <TD className="text-right tabular">{je.rate_type === "hourly" ? Number(je.minimum_hours) || "—" : "—"}</TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            )}
            {(Number(job.transport_charge) > 0 || Number(job.labour_charge) > 0 || Number(job.other_charges) > 0) && (
              <div className="grid gap-2 border-t border-line px-5 py-3 text-sm sm:grid-cols-3">
                {Number(job.transport_charge) > 0 && <Charge label={job.transport_description || "Transport"} value={job.transport_charge} />}
                {Number(job.labour_charge) > 0 && <Charge label={job.labour_description || "Labour"} value={job.labour_charge} />}
                {Number(job.other_charges) > 0 && <Charge label={job.other_charges_description || "Other charges"} value={job.other_charges} />}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Job cards"
              description="One digital job card per working day."
              action={["scheduled", "active", "completed"].includes(status) && equipment.length ? <OpenCardControl jobId={id} today={todayISO()} /> : undefined}
            />
            {!cards.length ? (
              <CardBody><p className="text-sm text-muted">No job cards yet. The operator opens one on their phone when work starts.</p></CardBody>
            ) : (
              <Table>
                <THead><tr><TH>Card</TH><TH>Date</TH><TH>Operator</TH><TH className="text-right">Hours</TH><TH>Signed</TH><TH>Status</TH></tr></THead>
                <TBody>
                  {cards.map((c) => {
                    const sigs = c.job_card_signatures.map((s) => s.signer_type);
                    return (
                      <TR key={c.id}>
                        <TD><Link href={`/job-cards/${c.id}`} className="font-semibold hover:underline">{c.card_number}</Link></TD>
                        <TD>{formatDate(c.work_date)}</TD>
                        <TD className="text-muted">{first(c.operators)?.full_name ?? "—"}</TD>
                        <TD className="text-right tabular">{c.total_hours ?? "—"}</TD>
                        <TD>
                          {sigs.includes("customer") ? <Badge tone="success">Customer</Badge> : <Badge tone={c.status === "open" ? "neutral" : "warning"}>No customer sig.</Badge>}
                        </TD>
                        <TD><JobCardStatusBadge status={c.status} locked={c.locked} /></TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            )}
          </Card>

          {job.invoices.length > 0 && (
            <Card>
              <CardHeader title="Invoice" />
              <Table>
                <THead><tr><TH>Invoice</TH><TH>Date</TH><TH>Status</TH><TH className="text-right">Total</TH></tr></THead>
                <TBody>
                  {job.invoices.map((i) => (
                    <TR key={i.id}>
                      <TD><Link href={`/invoices/${i.id}`} className="font-semibold hover:underline">{i.invoice_number ?? "Draft"}</Link></TD>
                      <TD>{formatDate(i.invoice_date)}</TD>
                      <TD><InvoiceStatusBadge status={i.status} /></TD>
                      <TD className="text-right tabular">{user.role === "admin" || i.status !== "cancelled" ? formatMoney(i.total) : "—"}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </Card>
          )}

          <Card>
            <CardHeader title="Activity" />
            <CardBody className="py-2"><ActivityList logs={(logs ?? []) as ActivityLog[]} /></CardBody>
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          {canInvoice && (
            <Card className="border-brand bg-brand-50/50">
              <CardBody>
                <p className="flex items-center gap-2 font-display text-lg font-bold uppercase"><ClipboardCheck className="h-5 w-5 text-brand-dark" /> Ready for invoicing</p>
                <p className="mt-1 text-sm text-ink-2">Job cards are in. Review hours and charges — the invoice draft is generated automatically, no retyping.</p>
                <Button asChild className="mt-3 w-full" size="lg"><Link href={`/jobs/${id}/review`}>Review &amp; create invoice</Link></Button>
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title="Site & contact" />
            <CardBody className="space-y-2 text-sm">
              <Info label="Site" value={job.site_name} />
              <Info label="Address" value={job.site_address} />
              <Info label="Contact" value={job.contact_person} />
              {job.contact_phone && <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-muted" /><a href={`tel:${job.contact_phone}`} className="hover:underline">{job.contact_phone}</a></p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Schedule" />
            <CardBody className="space-y-2 text-sm">
              <Info label="Hire type" value={HIRE_TYPES[job.hire_type as HireType]} />
              <Info label="Main operator" value={first(job.operators)?.full_name ?? "Unassigned"} />
              <Info label="Start" value={`${formatDate(job.start_date)} ${formatTime(job.start_time)}`} />
              <Info label="Expected end" value={formatDate(job.expected_end_date)} />
              <Info label="Completed" value={job.completed_at ? formatDateTime(job.completed_at) : null} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="References" />
            <CardBody className="space-y-2 text-sm">
              <Info label="Purchase order" value={job.purchase_order_number} />
              <Info label="Customer reference" value={job.customer_reference} />
              <Info label="Work description" value={job.description} />
              <Info label="Notes for operator / customer" value={job.customer_notes} />
              {job.internal_notes && <div className="rounded-md bg-canvas px-3 py-2"><p className="text-[11px] font-bold uppercase tracking-wider text-muted">Internal notes</p><p className="whitespace-pre-line">{job.internal_notes}</p></div>}
              <p className="pt-1 text-xs text-muted">Created {formatDateTime(job.created_at)} by {first(job.created_by_profile)?.full_name ?? "System"}</p>
            </CardBody>
          </Card>
          {emails && emails.length > 0 && (
            <Card>
              <CardHeader title="Emails" />
              <CardBody className="py-2">
                <ul className="divide-y divide-line text-sm">
                  {emails.map((m) => (
                    <li key={m.id} className="py-2">
                      <p className="font-medium">{m.email_type.replace(/_/g, " ")} → {m.recipient}</p>
                      <p className="text-xs text-muted">{formatDateTime(m.created_at)} · <span className={m.status === "failed" ? "text-danger" : ""}>{m.status}</span>{m.error ? ` — ${m.error}` : ""}</p>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="text-right font-medium text-ink">{value || "—"}</span>
    </div>
  );
}
function Charge({ label, value }: { label: string; value: number }) {
  return (
    <div><p className="text-xs text-muted">{label}</p><p className="font-semibold tabular">{formatMoney(value)}</p></div>
  );
}
