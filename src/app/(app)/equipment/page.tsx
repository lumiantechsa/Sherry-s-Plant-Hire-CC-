import Link from "next/link";
import type { Metadata } from "next";
import { Plus, Truck } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { EquipmentStatusBadge } from "@/components/app/status-badges";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EQUIPMENT_STATUS, EQUIPMENT_STATUSES, EQUIPMENT_TYPES, type EquipmentStatus } from "@/lib/constants";
import { escapeFilterValue, first, cn } from "@/lib/utils";
import { formatMoney, formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "Equipment" };

export default async function EquipmentPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; type?: string }> }) {
  await requireUser(STAFF);
  const { q = "", status = "", type = "" } = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("equipment")
    .select("id, asset_number, name, equipment_type, make, model, registration_number, status, current_location, hourly_rate, daily_rate, meter_reading, current_job:jobs!equipment_current_job_fk(id, job_number, customers(name)), operators(full_name)")
    .eq("is_active", true)
    .order("asset_number");
  if (EQUIPMENT_STATUSES.includes(status as EquipmentStatus)) query = query.eq("status", status as EquipmentStatus);
  if (type) query = query.eq("equipment_type", type);
  const term = escapeFilterValue(q);
  if (term) query = query.or(`name.ilike.%${term}%,asset_number.ilike.%${term}%,registration_number.ilike.%${term}%,serial_number.ilike.%${term}%,make.ilike.%${term}%`);

  const [{ data: rows }, { data: all }] = await Promise.all([query, supabase.from("equipment").select("status").eq("is_active", true)]);
  const counts = Object.fromEntries(EQUIPMENT_STATUSES.map((s) => [s, (all ?? []).filter((e) => e.status === s).length]));

  return (
    <div>
      <PageHeader
        title="Plant register"
        subtitle={`${all?.length ?? 0} machines in the fleet`}
        actions={<Button asChild><Link href="/equipment/new"><Plus /> Add equipment</Link></Button>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href="/equipment" className={cn("rounded-md border px-3 py-1.5 text-sm font-semibold", !status ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-3 hover:border-ink-3")}>
          All · {all?.length ?? 0}
        </Link>
        {EQUIPMENT_STATUSES.map((s) => (
          <Link
            key={s}
            href={`/equipment?status=${s}`}
            className={cn("rounded-md border px-3 py-1.5 text-sm font-semibold", status === s ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-3 hover:border-ink-3")}
          >
            {EQUIPMENT_STATUS[s].label} · {counts[s]}
          </Link>
        ))}
      </div>
      <Card>
        <form className="flex flex-wrap gap-2 border-b border-line p-3 sm:px-5">
          {status && <input type="hidden" name="status" value={status} />}
          <Input name="q" defaultValue={q} placeholder="Search asset no., name, registration, serial…" className="max-w-sm" />
          <Select name="type" defaultValue={type} className="w-48">
            <option value="">All types</option>
            {EQUIPMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
          <Button type="submit" variant="dark">Filter</Button>
        </form>
        {!rows?.length ? (
          <EmptyState icon={Truck} title="No equipment found" />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Asset no.</TH><TH>Equipment</TH><TH>Type</TH><TH>Reg.</TH><TH>Status</TH><TH>Location / current job</TH>
                <TH className="text-right">Hour meter</TH><TH className="text-right">Hourly</TH><TH className="text-right">Daily</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((e) => {
                const job = first(e.current_job);
                return (
                  <TR key={e.id}>
                    <TD className="font-mono text-xs font-semibold">{e.asset_number}</TD>
                    <TD>
                      <Link href={`/equipment/${e.id}`} className="font-semibold text-ink hover:underline">{e.name}</Link>
                      <div className="text-xs text-muted">{[e.make, e.model].filter(Boolean).join(" ")}</div>
                    </TD>
                    <TD className="text-muted">{e.equipment_type}</TD>
                    <TD className="text-muted">{e.registration_number ?? "—"}</TD>
                    <TD><EquipmentStatusBadge status={e.status} /></TD>
                    <TD className="max-w-[260px] truncate">
                      {job ? (
                        <Link href={`/jobs/${job.id}`} className="hover:underline">
                          <span className="font-semibold">{job.job_number}</span> <span className="text-muted">· {first(job.customers)?.name}</span>
                        </Link>
                      ) : (
                        <span className="text-muted">{e.current_location ?? "—"}</span>
                      )}
                    </TD>
                    <TD className="text-right tabular">{formatNumber(e.meter_reading, 1)}</TD>
                    <TD className="text-right tabular">{formatMoney(e.hourly_rate)}</TD>
                    <TD className="text-right tabular">{formatMoney(e.daily_rate)}</TD>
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
