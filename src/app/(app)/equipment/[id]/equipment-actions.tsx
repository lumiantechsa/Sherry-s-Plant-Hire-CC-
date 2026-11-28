"use client";
import * as React from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { changeEquipmentStatus, deleteCustomerRate, saveCustomerRate } from "@/lib/actions/equipment";
import { ActionForm, Field, FormMessage, SubmitButton } from "@/components/app/form";
import { ActionButton } from "@/components/app/action-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { EQUIPMENT_STATUS, EQUIPMENT_STATUSES, type EquipmentStatus } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import type { ActionState } from "@/lib/action-state";

function useDialogAction(fn: (p: ActionState, f: FormData) => Promise<ActionState>) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const [state, action, actionPending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const res = await fn(prev, fd);
    if (res?.ok) {
      setOpen(false);
      router.refresh();
    }
    return res;
  }, undefined);
  return { open, setOpen, state, action, actionPending };
}

export function StatusDialog({ id, status }: { id: string; status: EquipmentStatus }) {
  const { open, setOpen, state, action, actionPending } = useDialogAction(changeEquipmentStatus);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline">Change status</Button></DialogTrigger>
      <DialogContent title="Change equipment status" description="Hire statuses are normally set automatically by jobs. Use this for maintenance, breakdowns and corrections.">
        <ActionForm action={action} pending={actionPending} className="grid gap-4">
          <input type="hidden" name="id" value={id} />
          <Field label="New status" name="status">
            <Select id="status" name="status" defaultValue={status}>
              {EQUIPMENT_STATUSES.map((s) => <option key={s} value={s}>{EQUIPMENT_STATUS[s].label}</option>)}
            </Select>
          </Field>
          <Field label="Reason / maintenance note" name="reason" hint="Required for maintenance and out of service. Added to the maintenance log.">
            <Textarea id="reason" name="reason" maxLength={300} placeholder="e.g. 250-hour service, hydraulic leak on boom ram" />
          </Field>
          <FormMessage state={state?.ok ? undefined : state} />
          <div className="flex justify-end"><SubmitButton>Update status</SubmitButton></div>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

interface RateRow {
  id: string;
  customer_id: string;
  customer_name: string;
  hourly_rate: number | null;
  daily_rate: number | null;
  weekly_rate: number | null;
  transport_rate: number | null;
  notes: string | null;
}

export function CustomerRates({ equipmentId, rates, customers }: { equipmentId: string; rates: RateRow[]; customers: { id: string; name: string }[] }) {
  const { open, setOpen, state, action, actionPending } = useDialogAction(saveCustomerRate);
  const fe = state?.fieldErrors ?? {};
  return (
    <div>
      {rates.length === 0 ? (
        <p className="py-2 text-sm text-muted">No customer-specific rates. Standard rates apply.</p>
      ) : (
        <ul className="divide-y divide-line text-sm">
          {rates.map((r) => (
            <li key={r.id} className="flex items-start gap-2 py-2">
              <div className="flex-1">
                <p className="font-semibold">{r.customer_name}</p>
                <p className="text-muted">
                  {[r.hourly_rate != null && `${formatMoney(r.hourly_rate)}/hr`, r.daily_rate != null && `${formatMoney(r.daily_rate)}/day`, r.weekly_rate != null && `${formatMoney(r.weekly_rate)}/wk`, r.transport_rate != null && `transport ${formatMoney(r.transport_rate)}`].filter(Boolean).join(" · ")}
                </p>
                {r.notes && <p className="text-xs text-muted">{r.notes}</p>}
              </div>
              <ActionButton variant="ghost" size="icon" action={() => deleteCustomerRate(r.id, equipmentId)} confirm={{ title: "Remove negotiated rate?", confirmLabel: "Remove" }}>
                <Trash2 />
              </ActionButton>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild><Button variant="outline" size="sm" className="mt-2"><Plus /> Add customer rate</Button></DialogTrigger>
        <DialogContent title="Negotiated customer rate" description="Pre-fills on new jobs for this customer. Leave blank to use the standard rate.">
          <ActionForm action={action} pending={actionPending} className="grid gap-4">
            <input type="hidden" name="equipment_id" value={equipmentId} />
            <Field label="Customer" name="customer_id" error={fe.customer_id}>
              <Select id="customer_id" name="customer_id" required defaultValue="">
                <option value="" disabled>Select customer…</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              {(["hourly_rate", "daily_rate", "weekly_rate", "transport_rate"] as const).map((k) => (
                <Field key={k} label={{ hourly_rate: "Hourly (R)", daily_rate: "Daily (R)", weekly_rate: "Weekly (R)", transport_rate: "Transport (R)" }[k]} name={k} error={fe[k]}>
                  <Input id={k} name={k} type="number" step="0.01" min={0} />
                </Field>
              ))}
            </div>
            <Field label="Notes" name="notes"><Input id="notes" name="notes" placeholder="e.g. Annual rate agreement 2026" /></Field>
            <FormMessage state={state?.ok ? undefined : state} />
            <div className="flex justify-end"><SubmitButton>Save rate</SubmitButton></div>
          </ActionForm>
        </DialogContent>
      </Dialog>
    </div>
  );
}
