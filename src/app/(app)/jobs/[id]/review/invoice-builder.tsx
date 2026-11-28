"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2, Sparkles, XCircle, FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { calculateInvoice, describeWork, extraQuantity, resolveExtraRate } from "@/lib/billing/calculate";
import { checkJobForInvoicing } from "@/lib/billing/checks";
import type { BillingCard, BillingDefaults, BillingEquipment, BillingJob } from "@/lib/billing/types";
import { generateInvoiceDraft, suggestDescription } from "@/lib/actions/jobs";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

export function InvoiceBuilder({ jobId, job, equipment, cards, defaults, aiEnabled }: {
  jobId: string;
  job: BillingJob;
  equipment: BillingEquipment[];
  cards: BillingCard[];
  defaults: BillingDefaults;
  aiEnabled: boolean;
}) {
  const router = useRouter();
  const extras = cards.filter((c) => c.status !== "open").flatMap((c) => c.entries.filter((e) => e.entryType !== "equipment").map((e) => ({ ...e, cardNumber: c.cardNumber })));
  const [rates, setRates] = React.useState<Record<string, number>>(() =>
    Object.fromEntries(extras.map((e) => [e.id, resolveExtraRate(e, defaults, {})])),
  );
  const input = { job, equipment, cards, defaults, extraRates: rates };
  const result = calculateInvoice(input);
  const issues = checkJobForInvoicing(input);
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");
  const [description, setDescription] = React.useState(() => describeWork(job, equipment, result));
  const [ack, setAck] = React.useState(false);
  const [pending, start] = React.useTransition();
  const [aiPending, startAi] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  const [aiNote, setAiNote] = React.useState<string | null>(null);

  const generate = () =>
    start(async () => {
      setError(null);
      const res = await generateInvoiceDraft(jobId, { extraRates: rates, description, acknowledgeWarnings: ack });
      if (res?.error) setError(res.error);
      else if (res?.redirectTo) router.push(res.redirectTo);
    });

  return (
    <div className="flex flex-col gap-4 xl:sticky xl:top-20">
      <Card className="border-ink">
        <CardHeader title="Invoice preview" description="Calculated automatically from the job cards and agreed rates." />
        {extras.length > 0 && (
          <div className="border-b border-line bg-brand-50/60 px-5 py-3">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-ink-2">Rates for site extras</p>
            <div className="flex flex-col gap-2">
              {extras.map((x) => (
                <label key={x.id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{x.description} <span className="text-muted">× {extraQuantity(x)} {x.unit}</span></span>
                  <span className="text-muted">R</span>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={rates[x.id] ?? 0}
                    onChange={(e) => setRates({ ...rates, [x.id]: Number(e.target.value) })}
                    className={cn("h-8 w-28 text-right", !(rates[x.id] > 0) && "border-danger")}
                    aria-label={`Rate for ${x.description}`}
                  />
                </label>
              ))}
            </div>
          </div>
        )}
        <div className="divide-y divide-line">
          {result.lines.map((l, i) => (
            <div key={i} className="flex gap-3 px-5 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="text-ink">{l.description}</p>
                <p className="text-xs text-muted tabular">{l.quantity} {l.unit} × {formatMoney(l.unitPrice)}</p>
              </div>
              <p className="font-semibold tabular">{formatMoney(l.amount)}</p>
            </div>
          ))}
          {result.lines.length === 0 && <p className="px-5 py-4 text-sm text-muted">No billable lines yet.</p>}
        </div>
        <div className="space-y-1 border-t-2 border-ink px-5 py-3 text-sm">
          <Row label="Subtotal" value={formatMoney(result.subtotal)} />
          <Row label={`VAT (${result.vatRate}%)`} value={formatMoney(result.vatAmount)} />
          <div className="flex justify-between pt-1 font-display text-2xl font-bold"><span>Total</span><span className="tabular">{formatMoney(result.total)}</span></div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Checks before invoicing" />
        <CardBody className="space-y-1.5 text-sm">
          {issues.length === 0 && <p className="flex items-center gap-2 font-medium text-success"><CheckCircle2 className="h-4 w-4" /> All checks passed — nothing missing.</p>}
          {errors.map((i, n) => <p key={`e${n}`} className="flex items-start gap-2 font-medium text-danger"><XCircle className="mt-0.5 h-4 w-4 shrink-0" />{i.message}</p>)}
          {warnings.map((i, n) => <p key={`w${n}`} className="flex items-start gap-2 text-[#8a4b03]"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{i.message}</p>)}
          {warnings.length > 0 && errors.length === 0 && (
            <label className="mt-2 flex items-start gap-2 rounded-md bg-canvas px-3 py-2 font-medium">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#1f2328]" />
              I&apos;ve reviewed these warnings and want to continue.
            </label>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Invoice description"
          action={
            <Button
              variant="outline"
              size="sm"
              disabled={aiPending}
              onClick={() =>
                startAi(async () => {
                  setAiNote(null);
                  const res = await suggestDescription(jobId, rates);
                  if (res.error) setAiNote(res.error);
                  else if (res.text) {
                    setDescription(res.text);
                    setAiNote(res.source === "ai" ? "AI suggestion inserted — review before generating." : "AI is not configured; used the standard wording.");
                  }
                })
              }
            >
              {aiPending ? <Loader2 className="animate-spin" /> : <Sparkles />} {aiEnabled ? "Suggest with AI" : "Suggest wording"}
            </Button>
          }
        />
        <CardBody>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={2000} aria-label="Invoice description" />
          {aiNote && <p className="mt-1 text-xs text-muted">{aiNote}</p>}
        </CardBody>
      </Card>

      {error && <p className="rounded-md border border-danger/30 bg-danger-50 px-3 py-2 text-sm text-danger">{error}</p>}
      <Button size="xl" onClick={generate} disabled={pending || errors.length > 0 || (warnings.length > 0 && !ack)} className="w-full">
        {pending ? <Loader2 className="animate-spin" /> : <FileCheck2 />} Approve job cards &amp; generate invoice draft
      </Button>
      <p className="text-center text-xs text-muted">Creates a draft only — nothing is sent to the customer until management approves it.</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between text-ink-2"><span>{label}</span><span className="tabular">{value}</span></div>;
}
