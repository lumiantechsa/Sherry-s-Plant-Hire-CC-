import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Pencil, Truck } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { EquipmentStatusBadge, JobStatusBadge } from "@/components/app/status-badges";
import { ActionButton } from "@/components/app/action-button";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { setEquipmentActive } from "@/lib/actions/equipment";
import { signedUrls } from "@/lib/storage";
import { EQUIPMENT_STATUS, RATE_TYPE } from "@/lib/constants";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import { first } from "@/lib/utils";
import { CustomerRates, StatusDialog } from "./equipment-actions";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("equipment").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Equipment" };
}

export default async function EquipmentProfile({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(STAFF);
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: e }, { data: summary }, { data: history }, { data: statusLog }, { data: rates }, { data: customers }] = await Promise.all([
    supabase.from("equipment").select("*, operators(full_name), current_job:jobs!equipment_current_job_fk(id, job_number, site_name, status, customers(name), operators(full_name))").eq("id", id).maybeSingle(),
    supabase.from("equipment_summary").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("job_equipment")
      .select("id, rate_type, rate, jobs!inner(id, job_number, status, start_date, actual_completion_date, site_name, customers(name))")
      .eq("equipment_id", id)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase.from("equipment_status_history").select("id, from_status, to_status, reason, changed_at, profiles(full_name), jobs(job_number)").eq("equipment_id", id).order("changed_at", { ascending: false }).limit(15),
    supabase.from("equipment_rates").select("*, customers(name)").eq("equipment_id", id),
    supabase.from("customers").select("id, name").eq("is_active", true).order("name"),
  ]);
  if (!e) notFound();
  const photo = e.photo_path ? (await signedUrls(supabase, "equipment", [e.photo_path])).get(e.photo_path) : null;
  const job = first(e.current_job);

  return (
    <div>
      <PageHeader
        back={{ href: "/equipment", label: "Plant register" }}
        eyebrow={<span className="font-mono text-sm font-semibold text-muted">{e.asset_number}</span>}
        title={e.name}
        subtitle={[e.equipment_type, e.make, e.model, e.year, e.registration_number && `Reg ${e.registration_number}`].filter(Boolean).join(" · ")}
        actions={
          <>
            <StatusDialog id={e.id} status={e.status} />
            <Button asChild variant="outline"><Link href={`/equipment/${e.id}/edit`}><Pencil /> Edit</Link></Button>
            {user.role === "admin" && (
              <ActionButton
                variant={e.is_active ? "danger-outline" : "outline"}
                action={setEquipmentActive.bind(null, e.id, !e.is_active)}
                confirm={e.is_active ? { title: "Retire this machine?", description: "It will be hidden from the register and new jobs. History is kept.", confirmLabel: "Retire" } : undefined}
              >
                {e.is_active ? "Retire" : "Re-activate"}
              </ActionButton>
            )}
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Status" value={<span className="text-xl">{EQUIPMENT_STATUS[e.status].label}</span>} highlight={e.status === "hired_out"} />
        <StatCard label="Total hours hired" value={formatNumber(summary?.total_hours, 1)} />
        <StatCard label="Jobs" value={summary?.total_jobs ?? 0} />
        {user.role === "admin" ? <StatCard label="Revenue invoiced" value={formatMoney(summary?.revenue)} /> : <StatCard label="Hour meter" value={formatNumber(e.meter_reading, 1)} />}
      </div>

      <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
        <div className="flex flex-col gap-5">
          <Card className="overflow-hidden">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt={e.name} className="aspect-[4/3] w-full object-cover" />
            ) : (
              <div className="flex aspect-[4/3] items-center justify-center bg-canvas text-muted"><Truck className="h-16 w-16" /></div>
            )}
            <CardBody className="space-y-2 text-sm">
              <div className="flex items-center justify-between"><span className="text-muted">Status</span><EquipmentStatusBadge status={e.status} /></div>
              <Row label="Location" value={e.current_location} />
              <Row label="Hour meter" value={formatNumber(e.meter_reading, 1)} />
              <Row label="Default operator" value={first(e.operators)?.full_name} />
              <Row label="Serial / VIN" value={e.serial_number} />
              {e.notes && <p className="rounded-md bg-canvas px-3 py-2 text-ink-2">{e.notes}</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Standard rates" />
            <CardBody className="grid grid-cols-2 gap-3 text-sm">
              <Rate label="Hourly" value={e.hourly_rate} />
              <Rate label="Daily" value={e.daily_rate} />
              <Rate label="Weekly" value={e.weekly_rate} />
              <Rate label="Transport" value={e.transport_rate} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Customer rates" />
            <CardBody className="py-2">
              <CustomerRates
                equipmentId={e.id}
                customers={customers ?? []}
                rates={(rates ?? []).map((r) => ({ ...r, customer_name: first(r.customers)?.name ?? "" }))}
              />
            </CardBody>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          {job && (
            <Card className="border-brand">
              <CardHeader title="Current job" action={<JobStatusBadge status={job.status} />} />
              <CardBody className="text-sm">
                <Link href={`/jobs/${job.id}`} className="text-lg font-bold text-ink hover:underline">{job.job_number}</Link>
                <p className="text-muted">{first(job.customers)?.name} · {job.site_name}</p>
                {first(job.operators) && <p className="mt-1">Operator: {first(job.operators)?.full_name}</p>}
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title="Job history" />
            {!history?.length ? (
              <CardBody><p className="text-sm text-muted">Not hired yet.</p></CardBody>
            ) : (
              <Table>
                <THead><tr><TH>Job</TH><TH>Customer</TH><TH>Site</TH><TH>Start</TH><TH>Completed</TH><TH>Rate</TH><TH>Status</TH></tr></THead>
                <TBody>
                  {history.map((h) => {
                    const j = first(h.jobs)!;
                    return (
                      <TR key={h.id}>
                        <TD><Link href={`/jobs/${j.id}`} className="font-semibold hover:underline">{j.job_number}</Link></TD>
                        <TD>{first(j.customers)?.name}</TD>
                        <TD className="max-w-[200px] truncate text-muted">{j.site_name}</TD>
                        <TD>{formatDate(j.start_date)}</TD>
                        <TD>{formatDate(j.actual_completion_date)}</TD>
                        <TD className="tabular">{formatMoney(h.rate)} <span className="text-muted">/{RATE_TYPE[h.rate_type].unit.replace(/s$/, "")}</span></TD>
                        <TD><JobStatusBadge status={j.status} /></TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            )}
          </Card>
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Status history" />
              <CardBody className="py-2">
                <ul className="divide-y divide-line text-sm">
                  {(statusLog ?? []).map((s) => (
                    <li key={s.id} className="py-2">
                      <div className="flex items-center gap-2">
                        <EquipmentStatusBadge status={s.to_status} />
                        {first(s.jobs) && <span className="text-xs text-muted">{first(s.jobs)?.job_number}</span>}
                      </div>
                      {s.reason && <p className="mt-1 text-ink-2">{s.reason}</p>}
                      <p className="text-xs text-muted">{formatDateTime(s.changed_at)} · {first(s.profiles)?.full_name ?? "System"}</p>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Maintenance notes" />
              <CardBody>
                {e.maintenance_notes ? <p className="whitespace-pre-line text-sm text-ink-2">{e.maintenance_notes}</p> : <p className="text-sm text-muted">No maintenance recorded. Use “Change status → Maintenance” to log a service.</p>}
              </CardBody>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3"><span className="text-muted">{label}</span><span className="text-right font-medium">{value || "—"}</span></div>
  );
}
function Rate({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-canvas px-3 py-2">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{label}</p>
      <p className="font-display text-lg font-bold tabular">{formatMoney(value)}</p>
    </div>
  );
}
