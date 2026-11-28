"use client";
import { useActionState } from "react";
import Link from "next/link";
import { saveEquipment } from "@/lib/actions/equipment";
import { ActionForm, Field, FormMessage, SubmitButton } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { EQUIPMENT_TYPES } from "@/lib/constants";
import type { Database } from "@/types/database";

type Equipment = Database["public"]["Tables"]["equipment"]["Row"];

export function EquipmentForm({ equipment, operators }: { equipment?: Equipment; operators: { id: string; full_name: string }[] }) {
  const [state, action, actionPending] = useActionState(saveEquipment, undefined);
  const fe = state?.fieldErrors ?? {};
  const v = equipment;
  return (
    <ActionForm action={action} pending={actionPending} className="grid gap-4 lg:grid-cols-2">
      {v && <input type="hidden" name="id" value={v.id} />}
      <Card>
        <CardHeader title="Machine details" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Asset number" name="asset_number" error={fe.asset_number} required hint="e.g. SPH-TLB-03">
            <Input id="asset_number" name="asset_number" defaultValue={v?.asset_number} required className="uppercase" />
          </Field>
          <Field label="Equipment type" name="equipment_type" error={fe.equipment_type} required>
            <Select id="equipment_type" name="equipment_type" defaultValue={v?.equipment_type ?? "TLB"}>
              {EQUIPMENT_TYPES.map((t) => <option key={t}>{t}</option>)}
            </Select>
          </Field>
          <Field label="Equipment name" name="name" error={fe.name} required className="sm:col-span-2" hint="As it should appear on job cards and invoices.">
            <Input id="name" name="name" defaultValue={v?.name} required placeholder="e.g. CAT 428F TLB" />
          </Field>
          <Field label="Make" name="make"><Input id="make" name="make" defaultValue={v?.make ?? ""} /></Field>
          <Field label="Model" name="model"><Input id="model" name="model" defaultValue={v?.model ?? ""} /></Field>
          <Field label="Year" name="year" error={fe.year}><Input id="year" name="year" type="number" min={1950} max={2100} defaultValue={v?.year ?? ""} /></Field>
          <Field label="Registration number" name="registration_number"><Input id="registration_number" name="registration_number" defaultValue={v?.registration_number ?? ""} /></Field>
          <Field label="Serial / VIN" name="serial_number"><Input id="serial_number" name="serial_number" defaultValue={v?.serial_number ?? ""} /></Field>
          <Field label="Hour meter reading" name="meter_reading" error={fe.meter_reading} hint="Updated automatically from job cards.">
            <Input id="meter_reading" name="meter_reading" type="number" step="0.1" min={0} defaultValue={v?.meter_reading ?? ""} />
          </Field>
          <Field label="Default operator" name="default_operator_id">
            <Select id="default_operator_id" name="default_operator_id" defaultValue={v?.default_operator_id ?? ""}>
              <option value="">— None —</option>
              {operators.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
            </Select>
          </Field>
          <Field label="Current location" name="current_location">
            <Input id="current_location" name="current_location" defaultValue={v?.current_location ?? ""} placeholder="e.g. Boksburg Yard" />
          </Field>
          {!v && (
            <Field label="Initial status" name="status">
              <Select id="status" name="status" defaultValue="available">
                <option value="available">Available</option>
                <option value="maintenance">Maintenance</option>
                <option value="out_of_service">Out of Service</option>
              </Select>
            </Field>
          )}
        </CardBody>
      </Card>
      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader title="Standard rates" description="Used as defaults on new jobs. Customer-specific rates can be set on the equipment profile." />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            {(["hourly_rate", "daily_rate", "weekly_rate", "transport_rate"] as const).map((k) => (
              <Field key={k} label={{ hourly_rate: "Hourly rate (R)", daily_rate: "Daily rate (R)", weekly_rate: "Weekly rate (R)", transport_rate: "Transport / delivery (R)" }[k]} name={k} error={fe[k]}>
                <Input id={k} name={k} type="number" step="0.01" min={0} defaultValue={v?.[k] ?? 0} />
              </Field>
            ))}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Photo & notes" />
          <CardBody className="grid gap-4">
            <Field label="Equipment photo" name="photo" hint="JPG, PNG or WebP, up to 10 MB.">
              <Input id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="h-auto py-1.5" />
            </Field>
            <Field label="Notes" name="notes"><Textarea id="notes" name="notes" defaultValue={v?.notes ?? ""} /></Field>
          </CardBody>
        </Card>
      </div>
      <div className="flex flex-wrap items-center gap-3 lg:col-span-2">
        <SubmitButton size="lg">{v ? "Save changes" : "Add to register"}</SubmitButton>
        <Button asChild variant="outline" size="lg"><Link href={v ? `/equipment/${v.id}` : "/equipment"}>Cancel</Link></Button>
        <div className="flex-1"><FormMessage state={state} /></div>
      </div>
    </ActionForm>
  );
}
