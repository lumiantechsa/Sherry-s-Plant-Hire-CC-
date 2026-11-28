"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Camera, CheckCircle2, Clock, Loader2, Lock, MapPin, Minus, Phone, Plus, Save, Send, Trash2, Truck, Users, Package, PenLine, AlertTriangle, ImageIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { SignaturePad, SIG_H, SIG_W } from "@/components/app/signature-pad";
import { SignatureImage } from "@/components/app/signature-image";
import { clearCustomerSignature, deleteJobCardPhoto, saveJobCard, signJobCard, submitJobCard, uploadJobCardPhoto } from "@/lib/actions/job-cards";
import { workedHours } from "@/lib/billing/calculate";
import { PHOTO_CATEGORIES } from "@/lib/constants";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type ExtraType = "transport" | "labour" | "additional";
interface Entry { id: string; entry_type: string; description: string | null; meter_start: number | null; meter_finish: number | null; hours: number | null; loads: number | null; quantity: number | null; unit: string | null }
interface Sig { signer_type: string; signer_name: string; signed_at: string; strokes: string; canvas_width: number; canvas_height: number; comment: string | null }
export interface JobCardFormProps {
  card: {
    id: string; card_number: string | null; work_date: string; status: "open" | "submitted" | "approved"; locked: boolean;
    arrival_time: string | null; start_time: string | null; finish_time: string | null; break_minutes: number; travel_minutes: number;
    fuel_litres: number | null; fuel_notes: string | null; site_notes: string | null; operator_comments: string | null; customer_comments: string | null;
    returned_reason: string | null; override_reason: string | null;
  };
  job: { job_number: string | null; customer_name: string | null; site_name: string | null; site_address: string | null; contact_person: string | null; contact_phone: string | null; description: string | null; customer_notes: string | null; expected_end_date: string | null };
  entries: Entry[];
  signatures: Sig[];
  photos: { id: string; category: string; url: string | null; caption: string | null }[];
  operatorName: string;
  isStaff: boolean;
}

const BREAKS = [0, 15, 30, 45, 60, 90];
const TRAVEL = [0, 15, 30, 45, 60, 90, 120];
const EXTRA_PRESETS: { type: ExtraType; label: string; description: string; unit: string; icon: typeof Truck }[] = [
  { type: "transport", label: "Transport / load", description: "Additional transport load", unit: "loads", icon: Truck },
  { type: "labour", label: "Labour hours", description: "General labourer", unit: "hours", icon: Users },
  { type: "additional", label: "Other charge", description: "Dump site fees", unit: "item", icon: Package },
];

const nowHHMM = () => new Date().toTimeString().slice(0, 5);
const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

export function JobCardForm({ card, job, entries, signatures, photos, operatorName, isStaff }: JobCardFormProps) {
  const router = useRouter();
  const editable = card.status === "open" || (isStaff && !card.locked);
  const keyLocked = card.locked || !editable;
  const customerSig = signatures.find((s) => s.signer_type === "customer");
  const operatorSig = signatures.find((s) => s.signer_type === "operator");

  const [times, setTimes] = React.useState({
    arrival_time: card.arrival_time?.slice(0, 5) ?? "",
    start_time: card.start_time?.slice(0, 5) ?? "",
    finish_time: card.finish_time?.slice(0, 5) ?? "",
    break_minutes: card.break_minutes,
    travel_minutes: card.travel_minutes,
  });
  const [machines, setMachines] = React.useState(
    entries.filter((e) => e.entry_type === "equipment").map((e) => ({ id: e.id, description: e.description ?? "Machine", meter_start: e.meter_start?.toString() ?? "", meter_finish: e.meter_finish?.toString() ?? "", loads: e.loads ?? 0, hours: e.hours })),
  );
  const [extras, setExtras] = React.useState(
    entries.filter((e) => e.entry_type !== "equipment").map((e) => ({ key: e.id, id: e.id as string | null, entry_type: e.entry_type as ExtraType, description: e.description ?? "", quantity: Number(e.quantity ?? e.hours ?? 1), unit: e.unit ?? "" })),
  );
  const [notes, setNotes] = React.useState({
    fuel_litres: card.fuel_litres?.toString() ?? "",
    fuel_notes: card.fuel_notes ?? "",
    site_notes: card.site_notes ?? "",
    operator_comments: card.operator_comments ?? "",
    customer_comments: card.customer_comments ?? "",
  });
  const [dirty, setDirty] = React.useState(false);
  const [msg, setMsg] = React.useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [pending, start] = React.useTransition();
  const [finalDay, setFinalDay] = React.useState(Boolean(job.expected_end_date && card.work_date >= job.expected_end_date));

  const total = workedHours(times.start_time || null, times.finish_time || null, times.break_minutes);
  const touch = () => setDirty(true);

  const payload = () => ({
    arrival_time: times.arrival_time || null,
    start_time: times.start_time || null,
    finish_time: times.finish_time || null,
    break_minutes: times.break_minutes,
    travel_minutes: times.travel_minutes,
    fuel_litres: num(notes.fuel_litres),
    fuel_notes: notes.fuel_notes,
    site_notes: notes.site_notes,
    operator_comments: notes.operator_comments,
    customer_comments: notes.customer_comments,
    equipment: machines.map((m) => ({ id: m.id, meter_start: num(m.meter_start), meter_finish: num(m.meter_finish), hours: m.meter_start && m.meter_finish ? null : m.hours, loads: m.loads || null })),
    extras: extras.map((x) => ({ id: x.id, entry_type: x.entry_type, description: x.description, quantity: x.quantity, unit: x.unit })),
  });

  const save = async (quiet = false) => {
    const res = await saveJobCard(card.id, payload());
    if (res?.error) {
      setMsg({ tone: "err", text: res.error });
      return false;
    }
    setDirty(false);
    if (!quiet) setMsg({ tone: "ok", text: res?.message ?? "Saved" });
    return true;
  };

  const run = (fn: () => Promise<void>) => start(async () => { setMsg(null); await fn(); });

  return (
    <div className="flex flex-col gap-4 pb-48">
      {/* Job header */}
      <section className="overflow-hidden rounded-lg bg-ink text-white">
        <div className="hazard-stripe h-1.5" />
        <div className="px-4 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-display text-sm font-semibold uppercase tracking-widest text-brand">{card.card_number} · {formatDate(card.work_date)}</p>
              <h1 className="mt-0.5 font-display text-2xl font-bold uppercase leading-tight">{job.customer_name}</h1>
              <p className="text-white/80">{job.site_name}</p>
            </div>
            <span className={cn("rounded px-2 py-1 text-xs font-bold uppercase", card.status === "open" ? "bg-brand text-ink" : card.status === "submitted" ? "bg-warning text-white" : "bg-success text-white")}>
              {card.status === "open" ? (card.locked ? "Signed" : "In progress") : card.status}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {job.site_address && (
              <a href={`https://maps.google.com/?q=${encodeURIComponent(job.site_address)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-2 text-sm font-semibold">
                <MapPin className="h-4 w-4 text-brand" /> Directions
              </a>
            )}
            {job.contact_phone && (
              <a href={`tel:${job.contact_phone}`} className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-2 text-sm font-semibold">
                <Phone className="h-4 w-4 text-brand" /> {job.contact_person ?? "Call site"}
              </a>
            )}
          </div>
          {(job.description || job.customer_notes) && <p className="mt-3 text-sm text-white/80">{[job.description, job.customer_notes].filter(Boolean).join(" — ")}</p>}
        </div>
      </section>

      {card.returned_reason && card.status === "open" && (
        <Banner tone="warn" icon={AlertTriangle} title="Returned by the office">{card.returned_reason}</Banner>
      )}
      {card.status !== "open" && !editable && (
        <Banner tone="ok" icon={CheckCircle2} title={card.status === "approved" ? "Approved by the office" : "Submitted — thank you"}>This job card is locked. Contact the office if something needs to change.</Banner>
      )}
      {card.locked && card.status === "open" && (
        <Banner tone="info" icon={Lock} title="Customer has signed">Hours and meter readings are locked. Clear the customer signature to make changes.</Banner>
      )}
      {isStaff && card.override_reason && !card.locked && (
        <Banner tone="warn" icon={AlertTriangle} title="Manager override active">{card.override_reason} — changes are recorded in the audit log.</Banner>
      )}

      {/* Times */}
      <Section icon={Clock} title="Times">
        <div className="grid grid-cols-3 gap-2">
          {(["arrival_time", "start_time", "finish_time"] as const).map((k) => (
            <div key={k}>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted" htmlFor={k}>{{ arrival_time: "Arrive", start_time: "Start", finish_time: "Finish" }[k]}</label>
              <Input id={k} type="time" value={times[k]} disabled={keyLocked} onChange={(e) => { touch(); setTimes({ ...times, [k]: e.target.value }); }} className="h-12 px-2 text-center text-lg font-semibold" />
              <Button variant="outline" size="sm" className="mt-1 w-full" disabled={keyLocked} onClick={() => { touch(); setTimes({ ...times, [k]: nowHHMM() }); }}>Now</Button>
            </div>
          ))}
        </div>
        <ChipRow label="Break (minutes)" options={BREAKS} value={times.break_minutes} disabled={keyLocked} onChange={(v) => { touch(); setTimes({ ...times, break_minutes: v }); }} />
        <ChipRow label="Travel time (minutes)" options={TRAVEL} value={times.travel_minutes} disabled={keyLocked} onChange={(v) => { touch(); setTimes({ ...times, travel_minutes: v }); }} />
        <div className="mt-3 flex items-center justify-between rounded-md bg-ink px-4 py-3 text-white">
          <span className="text-sm font-semibold uppercase tracking-wider text-white/70">Total working hours</span>
          <span className="font-display text-3xl font-bold text-brand tabular">{total != null ? total.toFixed(2) : "—"}</span>
        </div>
      </Section>

      {/* Machines */}
      <Section icon={Truck} title="Machine hours">
        {machines.map((m, i) => {
          const start = num(m.meter_start);
          const finish = num(m.meter_finish);
          const meterHours = start != null && finish != null ? finish - start : null;
          return (
            <div key={m.id} className="rounded-md border border-line p-3">
              <p className="font-semibold text-ink">{m.description}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted">Meter start
                  <Input inputMode="decimal" value={m.meter_start} disabled={keyLocked} onChange={(e) => { touch(); setMachines(machines.map((x, j) => (j === i ? { ...x, meter_start: e.target.value } : x))); }} className="mt-1 h-12 text-lg font-semibold" />
                </label>
                <label className="text-xs font-bold uppercase tracking-wider text-muted">Meter finish
                  <Input inputMode="decimal" value={m.meter_finish} disabled={keyLocked} onChange={(e) => { touch(); setMachines(machines.map((x, j) => (j === i ? { ...x, meter_finish: e.target.value } : x))); }} className={cn("mt-1 h-12 text-lg font-semibold", meterHours != null && meterHours < 0 && "border-danger")} />
                </label>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <p className={cn("text-sm", meterHours != null && meterHours < 0 ? "font-semibold text-danger" : "text-muted")}>
                  {meterHours == null ? "Machine hours = working hours if no meter" : meterHours < 0 ? "Finish is lower than start" : <>Machine hours: <strong className="text-ink">{meterHours.toFixed(1)}</strong></>}
                </p>
                <Stepper label="Loads" value={m.loads} disabled={keyLocked} onChange={(v) => { touch(); setMachines(machines.map((x, j) => (j === i ? { ...x, loads: v } : x))); }} />
              </div>
            </div>
          );
        })}
      </Section>

      {/* Extras */}
      <Section icon={Package} title="Transport, labour & extras">
        {extras.length === 0 && <p className="text-sm text-muted">Add anything extra used on site — the office applies the rates.</p>}
        {extras.map((x) => (
          <div key={x.key} className="flex flex-wrap items-center gap-2 rounded-md border border-line p-2">
            <span className="rounded bg-canvas px-2 py-1 text-xs font-bold uppercase text-ink-3">{x.entry_type}</span>
            <Input value={x.description} disabled={keyLocked} onChange={(e) => { touch(); setExtras(extras.map((y) => (y.key === x.key ? { ...y, description: e.target.value } : y))); }} className="h-11 min-w-0 flex-1" aria-label="Description" />
            <Stepper label={x.unit || "qty"} value={x.quantity} step={x.entry_type === "labour" ? 0.5 : 1} disabled={keyLocked} onChange={(v) => { touch(); setExtras(extras.map((y) => (y.key === x.key ? { ...y, quantity: v } : y))); }} />
            {!keyLocked && <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => { touch(); setExtras(extras.filter((y) => y.key !== x.key)); }}><Trash2 /></Button>}
          </div>
        ))}
        {!keyLocked && (
          <div className="grid grid-cols-3 gap-2">
            {EXTRA_PRESETS.map((p) => (
              <Button key={p.type} variant="outline" className="h-auto flex-col gap-1 py-3 text-xs" onClick={() => { touch(); setExtras([...extras, { key: crypto.randomUUID(), id: null, entry_type: p.type, description: p.description, quantity: p.type === "labour" ? Math.max(1, Math.round((total ?? 8) * 2) / 2) : 1, unit: p.unit }]); }}>
                <p.icon className="!size-5" /> + {p.label}
              </Button>
            ))}
          </div>
        )}
      </Section>

      {/* Notes */}
      <Section icon={PenLine} title="Fuel & notes">
        <div className="grid grid-cols-[120px_1fr] gap-2">
          <label className="text-xs font-bold uppercase tracking-wider text-muted">Fuel (L)
            <Input inputMode="decimal" value={notes.fuel_litres} disabled={!editable} onChange={(e) => { touch(); setNotes({ ...notes, fuel_litres: e.target.value }); }} className="mt-1 h-11" />
          </label>
          <label className="text-xs font-bold uppercase tracking-wider text-muted">Fuel notes
            <Input value={notes.fuel_notes} disabled={!editable} onChange={(e) => { touch(); setNotes({ ...notes, fuel_notes: e.target.value }); }} className="mt-1 h-11" placeholder="e.g. Diesel top-up on site" />
          </label>
        </div>
        <label className="text-xs font-bold uppercase tracking-wider text-muted">Site notes
          <Textarea value={notes.site_notes} disabled={!editable} onChange={(e) => { touch(); setNotes({ ...notes, site_notes: e.target.value }); }} className="mt-1 text-base" placeholder="Work done, ground conditions, delays…" />
        </label>
        <label className="text-xs font-bold uppercase tracking-wider text-muted">Operator comments
          <Textarea value={notes.operator_comments} disabled={!editable} onChange={(e) => { touch(); setNotes({ ...notes, operator_comments: e.target.value }); }} className="mt-1 text-base" rows={2} />
        </label>
        {editable && (
          <Button variant="dark" size="lg" disabled={pending || !dirty} onClick={() => run(async () => { if (await save()) router.refresh(); })}>
            {pending ? <Loader2 className="animate-spin" /> : <Save />} {dirty ? "Save progress" : "Saved"}
          </Button>
        )}
      </Section>

      <PhotoSection cardId={card.id} photos={photos} canUpload={editable || isStaff} canDelete={editable} />

      {/* Customer sign-off */}
      <Section icon={PenLine} title="Customer sign-off">
        {customerSig ? (
          <SignedBlock sig={customerSig}>
            {card.status === "open" && (
              <Button variant="outline" size="sm" disabled={pending} onClick={() => run(async () => { const r = await clearCustomerSignature(card.id); if (r?.error) setMsg({ tone: "err", text: r.error }); else router.refresh(); })}>
                Clear signature to edit hours
              </Button>
            )}
          </SignedBlock>
        ) : editable && card.status === "open" ? (
          <SignForm
            defaultName={job.contact_person ?? ""}
            withComment
            label="Customer signs"
            disabled={pending}
            onSign={(name, strokes, comment) =>
              run(async () => {
                if (!(await save(true))) return;
                const r = await signJobCard(card.id, { signer_type: "customer", signer_name: name, strokes, canvas_width: SIG_W, canvas_height: SIG_H, comment });
                if (r?.error) setMsg({ tone: "err", text: r.error });
                else router.refresh();
              })
            }
          />
        ) : (
          <p className="text-sm font-medium text-warning">Not signed by the customer.</p>
        )}
      </Section>

      {/* Operator sign-off */}
      <Section icon={PenLine} title="Operator sign-off">
        {operatorSig ? (
          <SignedBlock sig={operatorSig} />
        ) : editable && card.status === "open" ? (
          <SignForm
            defaultName={operatorName}
            label="Operator signs"
            disabled={pending}
            onSign={(name, strokes) =>
              run(async () => {
                if (!(await save(true))) return;
                const r = await signJobCard(card.id, { signer_type: "operator", signer_name: name, strokes, canvas_width: SIG_W, canvas_height: SIG_H, comment: null });
                if (r?.error) setMsg({ tone: "err", text: r.error });
                else router.refresh();
              })
            }
          />
        ) : (
          <p className="text-sm text-muted">Not signed.</p>
        )}
      </Section>

      {msg && (
        <p role={msg.tone === "err" ? "alert" : "status"} className={cn("rounded-md px-3 py-2.5 text-sm font-medium", msg.tone === "err" ? "bg-danger-50 text-danger" : "bg-success-50 text-success")}>{msg.text}</p>
      )}

      {card.status === "open" && editable && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-3 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur lg:pl-64">
          <div className="mx-auto flex max-w-3xl flex-col gap-2">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={finalDay} onChange={(e) => setFinalDay(e.target.checked)} className="h-5 w-5 accent-[#1f2328]" />
              Last day — job complete, machine leaving site
            </label>
            <Button
              size="xl"
              className="w-full"
              disabled={pending || !operatorSig}
              onClick={() =>
                run(async () => {
                  if (dirty && !(await save(true))) return;
                  if (!customerSig && !window.confirm("The customer has not signed. Submit anyway? The office will be notified.")) return;
                  const r = await submitJobCard(card.id, finalDay);
                  if (r?.error) setMsg({ tone: "err", text: r.error });
                  else {
                    setMsg({ tone: "ok", text: r?.message ?? "Submitted" });
                    router.refresh();
                  }
                })
              }
            >
              {pending ? <Loader2 className="animate-spin" /> : <Send />} Submit Job Card
            </Button>
            {!operatorSig && <p className="text-center text-xs text-muted">Operator signature required before submitting.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function Section({ icon: Icon, title, children }: { icon: typeof Clock; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-white">
      <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 font-display text-lg font-bold uppercase tracking-wide"><Icon className="h-5 w-5 text-brand-dark" />{title}</h2>
      <div className="flex flex-col gap-3 px-4 py-4">{children}</div>
    </section>
  );
}

function Banner({ tone, icon: Icon, title, children }: { tone: "ok" | "warn" | "info"; icon: typeof Clock; title: string; children: React.ReactNode }) {
  const tones = { ok: "border-success/30 bg-success-50 text-success", warn: "border-warning/30 bg-warning-50 text-[#8a4b03]", info: "border-info/25 bg-info-50 text-[#1d4ed8]" };
  return (
    <div className={cn("flex gap-3 rounded-lg border px-4 py-3", tones[tone])}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0" />
      <div><p className="font-semibold">{title}</p><p className="text-sm">{children}</p></div>
    </div>
  );
}

function ChipRow({ label, options, value, onChange, disabled }: { label: string; options: number[]; value: number; onChange: (v: number) => void; disabled?: boolean }) {
  return (
    <div>
      <p className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={o} type="button" disabled={disabled} onClick={() => onChange(o)} className={cn("h-11 min-w-[52px] cursor-pointer rounded-md border px-3 text-base font-semibold disabled:cursor-not-allowed disabled:opacity-60", value === o ? "border-ink bg-ink text-brand" : "border-line-strong bg-white text-ink")}>
            {o}
          </button>
        ))}
        {!options.includes(value) && <span className="flex h-11 items-center rounded-md border border-ink bg-ink px-3 font-semibold text-brand">{value}</span>}
      </div>
    </div>
  );
}

function Stepper({ label, value, onChange, step = 1, disabled }: { label: string; value: number; onChange: (v: number) => void; step?: number; disabled?: boolean }) {
  return (
    <div className="flex items-center gap-1">
      <Button variant="outline" size="icon" className="h-11 w-11" disabled={disabled || value <= 0} onClick={() => onChange(Math.max(0, Math.round((value - step) * 10) / 10))} aria-label={`Less ${label}`}><Minus /></Button>
      <div className="w-14 text-center"><p className="font-display text-xl font-bold leading-none tabular">{value}</p><p className="text-[10px] uppercase text-muted">{label}</p></div>
      <Button variant="outline" size="icon" className="h-11 w-11" disabled={disabled} onClick={() => onChange(Math.round((value + step) * 10) / 10)} aria-label={`More ${label}`}><Plus /></Button>
    </div>
  );
}

function SignedBlock({ sig, children }: { sig: Sig; children?: React.ReactNode }) {
  return (
    <div className="rounded-md border border-success/30 bg-success-50/40 p-3">
      <SignatureImage strokes={sig.strokes} width={sig.canvas_width} height={sig.canvas_height} className="h-20 w-full max-w-sm" />
      <p className="font-semibold">{sig.signer_name}</p>
      <p className="text-xs text-muted">Signed {formatDateTime(sig.signed_at)}</p>
      {sig.comment && <p className="mt-1 text-sm italic">“{sig.comment}”</p>}
      {children && <div className="mt-2">{children}</div>}
    </div>
  );
}

function SignForm({ defaultName, label, onSign, withComment, disabled }: { defaultName: string; label: string; onSign: (name: string, strokes: string, comment: string | null) => void; withComment?: boolean; disabled?: boolean }) {
  const [name, setName] = React.useState(defaultName);
  const [comment, setComment] = React.useState("");
  const [strokes, setStrokes] = React.useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" className="h-12 text-base" aria-label="Signer name" />
      <SignaturePad onChange={setStrokes} />
      {withComment && <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Customer comment (optional)" className="h-11" aria-label="Customer comment" />}
      <Button size="lg" variant="dark" disabled={disabled || !strokes || name.trim().length < 2} onClick={() => strokes && onSign(name.trim(), strokes, comment.trim() || null)}>
        <PenLine /> {label}
      </Button>
    </div>
  );
}

async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/heic") return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.82));
}

function PhotoSection({ cardId, photos, canUpload, canDelete }: { cardId: string; photos: JobCardFormProps["photos"]; canUpload: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [category, setCategory] = React.useState("site");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    for (const f of Array.from(files)) {
      const blob = await compressImage(f);
      const fd = new FormData();
      fd.set("job_card_id", cardId);
      fd.set("category", category);
      fd.set("file", new File([blob], f.type === "application/pdf" ? f.name : f.name.replace(/\.\w+$/, ".jpg"), { type: blob.type || f.type }));
      const res = await uploadJobCardPhoto(fd);
      if (res?.error) {
        setError(res.error);
        break;
      }
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
    router.refresh();
  };

  return (
    <Section icon={Camera} title="Photos & documents">
      {photos.length > 0 ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((p) => (
            <div key={p.id} className="relative">
              {p.url ? (
                <a href={p.url} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={p.caption ?? p.category} className="aspect-square w-full rounded-md border border-line object-cover" />
                </a>
              ) : (
                <div className="flex aspect-square items-center justify-center rounded-md bg-canvas"><ImageIcon className="h-6 w-6 text-muted" /></div>
              )}
              <span className="absolute left-1 top-1 rounded bg-ink/80 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">{p.category}</span>
              {canDelete && (
                <button
                  type="button"
                  className="absolute right-1 top-1 cursor-pointer rounded bg-white/90 p-1 text-danger"
                  aria-label="Delete photo"
                  onClick={async () => { if (window.confirm("Delete this photo?")) { await deleteJobCardPhoto(p.id); router.refresh(); } }}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">No photos yet — add delivery, machine or site photos.</p>
      )}
      {canUpload && (
        <div className="flex flex-wrap gap-2">
          <Select value={category} onChange={(e) => setCategory(e.target.value)} className="h-12 w-40" aria-label="Photo type">
            {Object.entries(PHOTO_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <input ref={inputRef} type="file" accept="image/*,application/pdf" capture="environment" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
          <Button size="lg" variant="outline" className="flex-1" disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy ? <Loader2 className="animate-spin" /> : <Camera />} {busy ? "Uploading…" : "Take / add photo"}
          </Button>
        </div>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
    </Section>
  );
}
