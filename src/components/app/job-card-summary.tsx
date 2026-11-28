import Link from "next/link";
import { Camera, Fuel, PenLine } from "lucide-react";
import { JobCardStatusBadge } from "@/components/app/status-badges";
import { SignatureImage } from "@/components/app/signature-image";
import { Card } from "@/components/ui/card";
import { formatDate, formatDateTime, formatNumber, formatTime } from "@/lib/format";
import { entryHours } from "@/lib/billing/calculate";
import type { CheckIssue } from "@/lib/billing/types";
import type { JobBilling } from "@/lib/billing/load";
import { cn, first } from "@/lib/utils";

type CardRow = JobBilling["cardRows"][number];

export function JobCardSummary({ card, photoUrls, issues = [], actions }: {
  card: CardRow;
  photoUrls?: Map<string, string>;
  issues?: CheckIssue[];
  actions?: React.ReactNode;
}) {
  const entries = [...(card.job_card_entries ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const machines = entries.filter((e) => e.entry_type === "equipment");
  const extras = entries.filter((e) => e.entry_type !== "equipment");
  const sigs = card.job_card_signatures ?? [];
  const customerSig = sigs.find((s) => s.signer_type === "customer");
  const operatorSig = sigs.find((s) => s.signer_type === "operator");
  const photos = card.job_card_photos ?? [];
  const cardIssues = issues.filter((i) => i.cardId === card.id);

  return (
    <Card className={cn(cardIssues.some((i) => i.level === "error") && "border-danger/50")}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`/job-cards/${card.id}`} className="font-display text-lg font-bold uppercase hover:underline">{card.card_number}</Link>
          <span className="text-sm font-semibold text-ink-2">{formatDate(card.work_date)}</span>
          <JobCardStatusBadge status={card.status} locked={card.locked} />
          {card.source === "imported" && <span className="text-xs font-semibold text-info">Imported from paper</span>}
        </div>
        <div className="flex items-center gap-2">{actions}</div>
      </div>
      <div className="grid gap-4 px-4 py-3 sm:grid-cols-4 sm:px-5">
        <Metric label="Arrival" value={formatTime(card.arrival_time)} />
        <Metric label="Start – finish" value={`${formatTime(card.start_time)} – ${formatTime(card.finish_time)}`} />
        <Metric label="Break / travel" value={`${card.break_minutes} / ${card.travel_minutes} min`} />
        <Metric label="Hours worked" value={card.total_hours != null ? `${Number(card.total_hours).toFixed(2)}` : "—"} strong />
      </div>
      {machines.length > 0 && (
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full text-sm">
            <thead className="bg-canvas/70 text-[11px] uppercase tracking-wider text-muted">
              <tr><th className="px-5 py-2 text-left">Machine</th><th className="px-3 py-2 text-right">Meter start</th><th className="px-3 py-2 text-right">Meter finish</th><th className="px-3 py-2 text-right">Machine hrs</th><th className="px-5 py-2 text-right">Loads</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {machines.map((m) => (
                <tr key={m.id}>
                  <td className="px-5 py-2 font-medium">{m.description}</td>
                  <td className="px-3 py-2 text-right tabular">{formatNumber(m.meter_start, 1)}</td>
                  <td className="px-3 py-2 text-right tabular">{formatNumber(m.meter_finish, 1)}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular">{entryHours({ ...m, entryType: "equipment", jobEquipmentId: m.job_equipment_id, equipmentId: m.equipment_id, meterStart: m.meter_start, meterFinish: m.meter_finish, hours: m.hours }, { totalHours: card.total_hours }).toFixed(1)}</td>
                  <td className="px-5 py-2 text-right tabular">{m.loads ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {extras.length > 0 && (
        <div className="border-t border-line px-5 py-2 text-sm">
          <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-muted">Extras captured on site</p>
          <ul className="space-y-0.5">
            {extras.map((x) => (
              <li key={x.id} className="flex justify-between gap-3"><span><span className="capitalize text-muted">{x.entry_type}:</span> {x.description}</span><span className="tabular">{formatNumber(x.quantity ?? x.hours ?? x.loads)} {x.unit}</span></li>
            ))}
          </ul>
        </div>
      )}
      {(card.site_notes || card.operator_comments || card.customer_comments || card.fuel_litres || card.fuel_notes) && (
        <div className="grid gap-2 border-t border-line px-5 py-2 text-sm sm:grid-cols-2">
          {card.site_notes && <Note label="Site notes" text={card.site_notes} />}
          {card.operator_comments && <Note label="Operator comments" text={card.operator_comments} />}
          {card.customer_comments && <Note label="Customer comments" text={card.customer_comments} />}
          {(card.fuel_litres || card.fuel_notes) && <Note label="Fuel" text={`${card.fuel_litres ? `${card.fuel_litres} L` : ""} ${card.fuel_notes ?? ""}`} icon={<Fuel className="h-3.5 w-3.5" />} />}
        </div>
      )}
      <div className="grid gap-3 border-t border-line px-5 py-3 sm:grid-cols-2">
        <Sig label="Customer sign-off" sig={customerSig} />
        <Sig label="Operator sign-off" sig={operatorSig} />
      </div>
      {photos.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          <Camera className="h-4 w-4 text-muted" />
          {photos.map((p) => {
            const url = photoUrls?.get(p.storage_path);
            return url ? (
              <a key={p.id} href={url} target="_blank" rel="noreferrer" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={p.caption ?? p.category} className="h-14 w-14 rounded border border-line object-cover" />
              </a>
            ) : (
              <span key={p.id} className="rounded bg-canvas px-2 py-1 text-xs">{p.category}</span>
            );
          })}
        </div>
      )}
      {cardIssues.length > 0 && (
        <ul className="space-y-1 border-t border-line px-5 py-2 text-xs">
          {cardIssues.map((i, n) => (
            <li key={n} className={i.level === "error" ? "font-semibold text-danger" : "text-[#8a4b03]"}>{i.level === "error" ? "✕" : "!"} {i.message}</li>
          ))}
        </ul>
      )}
      {(card.returned_reason || card.override_reason) && (
        <div className="border-t border-line bg-warning-50 px-5 py-2 text-xs text-[#8a4b03]">
          {card.returned_reason && <p>Returned to operator: {card.returned_reason}</p>}
          {card.override_reason && <p>Manager override: {card.override_reason}</p>}
        </div>
      )}
      <p className="px-5 pb-2 text-[11px] text-muted">
        Operator: {first(card.operators)?.full_name ?? "—"}
        {card.submitted_at && ` · Submitted ${formatDateTime(card.submitted_at)}`}
        {card.approved_at && ` · Approved ${formatDateTime(card.approved_at)}`}
      </p>
    </Card>
  );
}

function Metric({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{label}</p>
      <p className={cn("tabular", strong ? "font-display text-2xl font-bold" : "font-semibold")}>{value}</p>
    </div>
  );
}
function Note({ label, text, icon }: { label: string; text: string; icon?: React.ReactNode }) {
  return (
    <div>
      <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted">{icon}{label}</p>
      <p className="whitespace-pre-line text-ink-2">{text}</p>
    </div>
  );
}
function Sig({ label, sig }: { label: string; sig?: { signer_name: string; signed_at: string; strokes: string; canvas_width: number; canvas_height: number; comment: string | null } }) {
  return (
    <div className={cn("rounded-md border px-3 py-2", sig ? "border-line" : "border-dashed border-warning/50 bg-warning-50/50")}>
      <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted"><PenLine className="h-3.5 w-3.5" />{label}</p>
      {sig ? (
        <>
          <SignatureImage strokes={sig.strokes} width={sig.canvas_width} height={sig.canvas_height} className="h-14 w-full max-w-[260px]" />
          <p className="text-sm font-semibold">{sig.signer_name}</p>
          <p className="text-xs text-muted">{formatDateTime(sig.signed_at)}</p>
          {sig.comment && <p className="mt-1 text-xs italic text-ink-2">“{sig.comment}”</p>}
        </>
      ) : (
        <p className="py-3 text-sm font-medium text-[#8a4b03]">Not signed</p>
      )}
    </div>
  );
}
