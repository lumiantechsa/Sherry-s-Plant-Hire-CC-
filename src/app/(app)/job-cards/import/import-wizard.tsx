"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, ScanLine, Sparkles, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field, Alert } from "@/components/app/form";
import { extractPaperJobCard, saveImportedJobCard } from "@/lib/actions/import";
import type { ExtractedCard } from "@/lib/ai/extract-job-card";

interface JobOption { id: string; job_number: string; customer_name: string; site_name: string | null; equipment: { job_equipment_id: string; name: string; asset_number: string; registration: string | null }[] }

const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function ImportWizard({ jobs, aiReady }: { jobs: JobOption[]; aiReady: boolean }) {
  const router = useRouter();
  const [step, setStep] = React.useState<"upload" | "review">("upload");
  const [pending, start] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  const [extracted, setExtracted] = React.useState<ExtractedCard | null>(null);
  const [filePath, setFilePath] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({ job_id: "", work_date: "", start_time: "", finish_time: "", break_minutes: 30, site_notes: "", customer_signed_name: "", is_final: false });
  const [machines, setMachines] = React.useState<Record<string, { meter_start: string; meter_finish: string; hours: string; loads: string }>>({});
  const [extras, setExtras] = React.useState<{ entry_type: "transport" | "labour" | "additional"; description: string; quantity: number }[]>([]);
  const job = jobs.find((j) => j.id === form.job_id);

  const applyExtraction = (d: ExtractedCard) => {
    const ref = norm(d.job_reference);
    const match = jobs.find((j) => ref && norm(j.job_number).includes(ref)) ?? jobs.find((j) => d.customer_name && norm(j.customer_name).includes(norm(d.customer_name).slice(0, 6)));
    setForm((f) => ({
      ...f,
      job_id: match?.id ?? "",
      work_date: d.work_date ?? "",
      start_time: d.start_time ?? "",
      finish_time: d.finish_time ?? "",
      break_minutes: d.break_minutes ?? 30,
      site_notes: [d.notes, d.confidence_notes && `AI note: ${d.confidence_notes}`].filter(Boolean).join("\n"),
      customer_signed_name: d.customer_signed ? (d.customer_name ?? "Customer") : "",
    }));
    if (match) mapMachines(match, d);
    setExtras(d.charges.map((c) => ({ entry_type: c.type, description: c.description, quantity: c.quantity ?? 1 })));
  };
  const mapMachines = (j: JobOption, d: ExtractedCard | null) => {
    const next: typeof machines = {};
    j.equipment.forEach((e, i) => {
      const hit = d?.equipment.find((x) => [norm(e.asset_number), norm(e.registration), norm(e.name).slice(0, 6)].some((k) => k && (norm(x.registration_or_asset).includes(k) || norm(x.description).includes(k)))) ?? d?.equipment[i];
      next[e.job_equipment_id] = { meter_start: hit?.meter_start?.toString() ?? "", meter_finish: hit?.meter_finish?.toString() ?? "", hours: hit?.hours?.toString() ?? "", loads: hit?.loads?.toString() ?? "" };
    });
    setMachines(next);
  };

  if (step === "upload") {
    return (
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="1 · Scan with AI" description="Photograph or scan an old paper job card. AI reads it, then you check every value before anything is saved." />
          <CardBody>
            {!aiReady && <Alert tone="info" className="mb-3">AI is not configured or switched off — use manual capture.</Alert>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                start(async () => {
                  setError(null);
                  const r = await extractPaperJobCard(fd);
                  if (r.error) setError(r.error);
                  else if (r.data) {
                    setExtracted(r.data);
                    setFilePath(r.filePath ?? null);
                    applyExtraction(r.data);
                    setStep("review");
                  }
                });
              }}
              className="grid gap-3"
            >
              <Input type="file" name="file" accept="image/jpeg,image/png,image/webp" capture="environment" required disabled={!aiReady} className="h-auto py-2" />
              <Button type="submit" size="lg" disabled={pending || !aiReady}>{pending ? <Loader2 className="animate-spin" /> : <Sparkles />} {pending ? "Reading job card…" : "Read job card"}</Button>
              {error && <p className="text-sm text-danger">{error}</p>}
            </form>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Or capture manually" description="Type in the values from the paper card." />
          <CardBody><Button variant="outline" size="lg" onClick={() => setStep("review")}><ScanLine /> Capture manually</Button></CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-5">
        {extracted && (
          <Alert tone="success" title="AI has read the job card">Check each value against the paper card — nothing is saved until you click Save. {extracted.customer_name && `Customer read as “${extracted.customer_name}”.`}</Alert>
        )}
        <Card>
          <CardHeader title="Job & times" />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Job" required className="sm:col-span-2">
              <Select value={form.job_id} onChange={(e) => { const j = jobs.find((x) => x.id === e.target.value); setForm({ ...form, job_id: e.target.value }); if (j) mapMachines(j, extracted); }}>
                <option value="">Select the job…</option>
                {jobs.map((j) => <option key={j.id} value={j.id}>{j.job_number} · {j.customer_name}{j.site_name ? ` · ${j.site_name}` : ""}</option>)}
              </Select>
            </Field>
            <Field label="Work date" required><Input type="date" value={form.work_date} onChange={(e) => setForm({ ...form, work_date: e.target.value })} /></Field>
            <Field label="Break (minutes)"><Input type="number" min={0} value={form.break_minutes} onChange={(e) => setForm({ ...form, break_minutes: Number(e.target.value) })} /></Field>
            <Field label="Start time" required><Input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} /></Field>
            <Field label="Finish time" required><Input type="time" value={form.finish_time} onChange={(e) => setForm({ ...form, finish_time: e.target.value })} /></Field>
            <Field label="Notes" className="sm:col-span-2"><Textarea value={form.site_notes} onChange={(e) => setForm({ ...form, site_notes: e.target.value })} rows={3} /></Field>
            <Field label="Signed on paper by" hint="Leave blank if the customer did not sign." className="sm:col-span-2"><Input value={form.customer_signed_name} onChange={(e) => setForm({ ...form, customer_signed_name: e.target.value })} /></Field>
          </CardBody>
        </Card>
        {job && (
          <Card>
            <CardHeader title="Machine hours" />
            <CardBody className="grid gap-3">
              {job.equipment.map((e) => {
                const m = machines[e.job_equipment_id] ?? { meter_start: "", meter_finish: "", hours: "", loads: "" };
                const set = (k: keyof typeof m, v: string) => setMachines({ ...machines, [e.job_equipment_id]: { ...m, [k]: v } });
                return (
                  <div key={e.job_equipment_id} className="grid gap-2 rounded-md border border-line p-3 sm:grid-cols-5">
                    <p className="font-semibold sm:col-span-5">{e.name} <span className="text-muted">{e.asset_number}</span></p>
                    <Field label="Meter start"><Input inputMode="decimal" value={m.meter_start} onChange={(ev) => set("meter_start", ev.target.value)} /></Field>
                    <Field label="Meter finish"><Input inputMode="decimal" value={m.meter_finish} onChange={(ev) => set("meter_finish", ev.target.value)} /></Field>
                    <Field label="Hours (if no meter)"><Input inputMode="decimal" value={m.hours} onChange={(ev) => set("hours", ev.target.value)} /></Field>
                    <Field label="Loads"><Input inputMode="numeric" value={m.loads} onChange={(ev) => set("loads", ev.target.value)} /></Field>
                  </div>
                );
              })}
            </CardBody>
          </Card>
        )}
        <Card>
          <CardHeader title="Extras" action={<Button variant="outline" size="sm" onClick={() => setExtras([...extras, { entry_type: "additional", description: "", quantity: 1 }])}><Plus /> Add</Button>} />
          <CardBody className="grid gap-2">
            {extras.length === 0 && <p className="text-sm text-muted">No extra charges.</p>}
            {extras.map((x, i) => (
              <div key={i} className="flex gap-2">
                <Select value={x.entry_type} onChange={(e) => setExtras(extras.map((y, j) => (j === i ? { ...y, entry_type: e.target.value as typeof x.entry_type } : y)))} className="w-36"><option value="transport">Transport</option><option value="labour">Labour</option><option value="additional">Other</option></Select>
                <Input value={x.description} onChange={(e) => setExtras(extras.map((y, j) => (j === i ? { ...y, description: e.target.value } : y)))} placeholder="Description" />
                <Input type="number" min={0} step="0.5" value={x.quantity} onChange={(e) => setExtras(extras.map((y, j) => (j === i ? { ...y, quantity: Number(e.target.value) } : y)))} className="w-24" />
                <Button variant="ghost" size="icon" onClick={() => setExtras(extras.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 /></Button>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>
      <Card className="h-fit xl:sticky xl:top-20">
        <CardHeader title="Save job card" />
        <CardBody className="grid gap-3">
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={form.is_final} onChange={(e) => setForm({ ...form, is_final: e.target.checked })} className="h-4 w-4 accent-[#1f2328]" /> Last day of the job (mark complete)</label>
          <p className="text-xs text-muted">The card is saved as <strong>submitted</strong> and marked “Imported from paper”, then goes through normal review and invoicing.</p>
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button
            size="lg"
            disabled={pending || !form.job_id}
            onClick={() =>
              start(async () => {
                setError(null);
                const n = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
                const r = await saveImportedJobCard({
                  ...form,
                  file_path: filePath,
                  machines: (job?.equipment ?? []).map((e) => {
                    const m = machines[e.job_equipment_id] ?? { meter_start: "", meter_finish: "", hours: "", loads: "" };
                    return { job_equipment_id: e.job_equipment_id, meter_start: n(m.meter_start), meter_finish: n(m.meter_finish), hours: n(m.hours), loads: m.loads ? Math.round(Number(m.loads)) : null };
                  }),
                  extras: extras.filter((x) => x.description.trim()),
                });
                if (r?.error) setError(r.error);
                else if (r?.redirectTo) router.push(r.redirectTo);
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Save reviewed job card
          </Button>
          <Button variant="ghost" onClick={() => setStep("upload")}>Back</Button>
        </CardBody>
      </Card>
    </div>
  );
}
