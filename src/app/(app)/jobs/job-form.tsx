"use client";
import * as React from "react";
import { useActionState } from "react";
import Link from "next/link";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { saveJob } from "@/lib/actions/jobs";
import { ActionForm, Field, FormMessage, SubmitButton } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { EQUIPMENT_STATUS, HIRE_TYPES, RATE_TYPE, RATE_TYPES, type EquipmentStatus, type RateType } from "@/lib/constants";
import { formatMoney } from "@/lib/format";

export interface FormCustomer { id: string; name: string; contact_person: string | null; phone: string | null; default_transport_rate: number | null }
export interface FormSite { id: string; customer_id: string; name: string; address: string | null; contact_person: string | null; contact_phone: string | null }
export interface FormEquipment {
  id: string; name: string; asset_number: string; status: EquipmentStatus; hourly_rate: number; daily_rate: number; weekly_rate: number;
  transport_rate: number; default_operator_id: string | null; current_job_number: string | null;
}
export interface FormRate { equipment_id: string; customer_id: string; hourly_rate: number | null; daily_rate: number | null; weekly_rate: number | null; transport_rate: number | null }
export interface FormOperator { id: string; full_name: string }
export interface JobFormValues {
  id?: string; status?: string; customer_id?: string; site_id?: string | null; site_name?: string | null; site_address?: string | null;
  contact_person?: string | null; contact_phone?: string | null; operator_id?: string | null; hire_type?: string; description?: string | null;
  start_date?: string | null; start_time?: string | null; expected_end_date?: string | null; transport_charge?: number; transport_description?: string | null;
  labour_charge?: number; labour_description?: string | null; other_charges?: number; other_charges_description?: string | null;
  purchase_order_number?: string | null; customer_reference?: string | null; internal_notes?: string | null; customer_notes?: string | null;
  equipment?: EquipmentRow[];
}
interface EquipmentRow { key: string; equipment_id: string; operator_id: string | null; rate_type: RateType; rate: number; minimum_hours: number }

export function JobForm({ values, customers, sites, equipment, rates, operators, defaultMinimumHours }: {
  values: JobFormValues;
  customers: FormCustomer[];
  sites: FormSite[];
  equipment: FormEquipment[];
  rates: FormRate[];
  operators: FormOperator[];
  defaultMinimumHours: number;
}) {
  const [state, action, actionPending] = useActionState(saveJob, undefined);
  const fe = state?.fieldErrors ?? {};
  const editing = Boolean(values.id);

  const [customerId, setCustomerId] = React.useState(values.customer_id ?? "");
  const [siteId, setSiteId] = React.useState(values.site_id ?? "");
  const [site, setSite] = React.useState({
    site_name: values.site_name ?? "",
    site_address: values.site_address ?? "",
    contact_person: values.contact_person ?? "",
    contact_phone: values.contact_phone ?? "",
  });
  const [hireType, setHireType] = React.useState(values.hire_type ?? "wet");
  const [operatorId, setOperatorId] = React.useState(values.operator_id ?? "");
  const [rows, setRows] = React.useState<EquipmentRow[]>(values.equipment ?? []);
  const [transport, setTransport] = React.useState<number>(values.transport_charge ?? 0);
  const transportTouched = React.useRef(editing);

  const customerSites = sites.filter((s) => s.customer_id === customerId);
  const eqById = React.useMemo(() => new Map(equipment.map((e) => [e.id, e])), [equipment]);

  const rateFor = React.useCallback(
    (equipmentId: string, type: RateType) => {
      const e = eqById.get(equipmentId);
      if (!e) return 0;
      const negotiated = rates.find((r) => r.equipment_id === equipmentId && r.customer_id === customerId);
      const key = type === "hourly" ? "hourly_rate" : type === "daily" ? "daily_rate" : type === "weekly" ? "weekly_rate" : null;
      if (!key) return 0;
      return Number(negotiated?.[key] ?? e[key] ?? 0);
    },
    [eqById, rates, customerId],
  );

  // Suggest transport from the machines (customer default wins) until the user edits it.
  React.useEffect(() => {
    if (transportTouched.current) return;
    const cust = customers.find((c) => c.id === customerId);
    const fromEquipment = rows.reduce((s, r) => {
      const negotiated = rates.find((x) => x.equipment_id === r.equipment_id && x.customer_id === customerId)?.transport_rate;
      return s + Number(negotiated ?? eqById.get(r.equipment_id)?.transport_rate ?? 0);
    }, 0);
    setTransport(cust?.default_transport_rate != null && rows.length ? Number(cust.default_transport_rate) : fromEquipment);
  }, [rows, customerId, customers, rates, eqById]);

  const onCustomer = (id: string) => {
    setCustomerId(id);
    setSiteId("");
    const c = customers.find((x) => x.id === id);
    setSite({ site_name: "", site_address: "", contact_person: c?.contact_person ?? "", contact_phone: c?.phone ?? "" });
    // Re-price rows for negotiated customer rates
    setRows((rs) => rs.map((r) => ({ ...r, rate: rateForCustomer(id, r.equipment_id, r.rate_type) })));
  };
  const rateForCustomer = (custId: string, equipmentId: string, type: RateType) => {
    const e = eqById.get(equipmentId);
    if (!e) return 0;
    const negotiated = rates.find((r) => r.equipment_id === equipmentId && r.customer_id === custId);
    const key = type === "hourly" ? "hourly_rate" : type === "daily" ? "daily_rate" : type === "weekly" ? "weekly_rate" : null;
    return key ? Number(negotiated?.[key] ?? e[key] ?? 0) : 0;
  };

  const onSite = (id: string) => {
    setSiteId(id);
    const s = sites.find((x) => x.id === id);
    if (s) {
      setSite((cur) => ({
        site_name: s.name,
        site_address: s.address ?? "",
        contact_person: s.contact_person ?? cur.contact_person,
        contact_phone: s.contact_phone ?? cur.contact_phone,
      }));
    }
  };

  const addRow = () => setRows((rs) => [...rs, { key: crypto.randomUUID(), equipment_id: "", operator_id: null, rate_type: hireType === "dry" ? "daily" : "hourly", rate: 0, minimum_hours: defaultMinimumHours }]);
  const updateRow = (key: string, patch: Partial<EquipmentRow>) =>
    setRows((rs) =>
      rs.map((r) => {
        if (r.key !== key) return r;
        const next = { ...r, ...patch };
        if (patch.equipment_id !== undefined) {
          const e = eqById.get(patch.equipment_id);
          next.rate = rateFor(patch.equipment_id, next.rate_type);
          if (e?.default_operator_id && hireType !== "dry") next.operator_id = e.default_operator_id;
          if (!operatorId && e?.default_operator_id && hireType !== "dry") setOperatorId(e.default_operator_id);
        }
        if (patch.rate_type !== undefined && next.equipment_id) next.rate = rateFor(next.equipment_id, patch.rate_type);
        return next;
      }),
    );

  const payload = JSON.stringify(
    rows.filter((r) => r.equipment_id).map((r) => ({ equipment_id: r.equipment_id, operator_id: r.operator_id || null, rate_type: r.rate_type, rate: r.rate, minimum_hours: r.minimum_hours })),
  );
  const conflicts = rows.map((r) => eqById.get(r.equipment_id)).filter((e): e is FormEquipment => Boolean(e && e.status !== "available" && e.current_job_number !== null && !(values.equipment ?? []).some((x) => x.equipment_id === e.id)));
  const unavailable = rows.map((r) => eqById.get(r.equipment_id)).filter((e): e is FormEquipment => Boolean(e && (e.status === "maintenance" || e.status === "out_of_service")));

  return (
    <ActionForm action={action} pending={actionPending} className="grid gap-5 xl:grid-cols-[1fr_380px]">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <input type="hidden" name="equipment_json" value={payload} />
      <div className="flex min-w-0 flex-col gap-5">
        <Card>
          <CardHeader title="1 · Customer & site" />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Customer" name="customer_id" error={fe.customer_id} required>
              <Select id="customer_id" name="customer_id" value={customerId} onChange={(e) => onCustomer(e.target.value)} required>
                <option value="" disabled>Select customer…</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Saved site" name="site_id" hint={customerId && !customerSites.length ? "No saved sites — type the site below." : undefined}>
              <Select id="site_id" name="site_id" value={siteId} onChange={(e) => onSite(e.target.value)} disabled={!customerId}>
                <option value="">— New / one-off site —</option>
                {customerSites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Site name" name="site_name" error={fe.site_name}>
              <Input id="site_name" name="site_name" value={site.site_name} onChange={(e) => setSite({ ...site, site_name: e.target.value })} placeholder="e.g. N12 Stormwater Upgrade" />
            </Field>
            <Field label="Site address" name="site_address">
              <Input id="site_address" name="site_address" value={site.site_address} onChange={(e) => setSite({ ...site, site_address: e.target.value })} />
            </Field>
            <Field label="Site contact" name="contact_person">
              <Input id="contact_person" name="contact_person" value={site.contact_person} onChange={(e) => setSite({ ...site, contact_person: e.target.value })} />
            </Field>
            <Field label="Contact number" name="contact_phone">
              <Input id="contact_phone" name="contact_phone" type="tel" value={site.contact_phone} onChange={(e) => setSite({ ...site, contact_phone: e.target.value })} />
            </Field>
            <Field label="Work description" name="description" className="sm:col-span-2">
              <Input id="description" name="description" defaultValue={values.description ?? ""} placeholder="e.g. Trenching for 250mm sewer line" />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="2 · Equipment & agreed rates"
            description="Rates pre-fill from negotiated customer rates, otherwise the machine's standard rate."
            action={<Button variant="outline" size="sm" onClick={addRow}><Plus /> Add machine</Button>}
          />
          <CardBody className="flex flex-col gap-3">
            {rows.length === 0 && (
              <button type="button" onClick={addRow} className="rounded-md border-2 border-dashed border-line-strong px-4 py-6 text-sm font-semibold text-muted hover:border-brand hover:text-ink">
                + Add the first machine
              </button>
            )}
            {rows.map((r, i) => {
              const e = eqById.get(r.equipment_id);
              return (
                <div key={r.key} className="rounded-md border border-line bg-canvas/50 p-3">
                  <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
                    <Field label={`Machine ${i + 1}`}>
                      <Select value={r.equipment_id} onChange={(ev) => updateRow(r.key, { equipment_id: ev.target.value })} aria-label="Equipment">
                        <option value="" disabled>Select equipment…</option>
                        {equipment.map((x) => (
                          <option key={x.id} value={x.id} disabled={rows.some((o) => o.key !== r.key && o.equipment_id === x.id)}>
                            {x.asset_number} · {x.name} — {EQUIPMENT_STATUS[x.status].label}{x.current_job_number ? ` (${x.current_job_number})` : ""}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Rate type">
                      <Select value={r.rate_type} onChange={(ev) => updateRow(r.key, { rate_type: ev.target.value as RateType })} aria-label="Rate type">
                        {RATE_TYPES.map((t) => <option key={t} value={t}>{RATE_TYPE[t].label}</option>)}
                      </Select>
                    </Field>
                    <Field label="Rate (R)">
                      <Input type="number" step="0.01" min={0} value={r.rate} onChange={(ev) => updateRow(r.key, { rate: Number(ev.target.value) })} aria-label="Rate" />
                    </Field>
                    <Field label="Min. hrs / day">
                      <Input type="number" step="0.5" min={0} max={24} value={r.minimum_hours} disabled={r.rate_type !== "hourly"} onChange={(ev) => updateRow(r.key, { minimum_hours: Number(ev.target.value) })} aria-label="Minimum hours" />
                    </Field>
                    <div className="flex items-end">
                      <Button variant="ghost" size="icon" aria-label="Remove machine" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}><Trash2 /></Button>
                    </div>
                  </div>
                  {hireType !== "dry" && (
                    <div className="mt-3 grid gap-3 md:grid-cols-[2fr_3fr]">
                      <Field label="Operator / driver for this machine">
                        <Select value={r.operator_id ?? ""} onChange={(ev) => updateRow(r.key, { operator_id: ev.target.value || null })} aria-label="Machine operator">
                          <option value="">— Same as main operator —</option>
                          {operators.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
                        </Select>
                      </Field>
                      {e && <p className="self-end pb-2 text-xs text-muted">Standard: {formatMoney(e.hourly_rate)}/hr · {formatMoney(e.daily_rate)}/day · {formatMoney(e.weekly_rate)}/wk</p>}
                    </div>
                  )}
                </div>
              );
            })}
            {unavailable.length > 0 && (
              <p className="flex items-start gap-2 rounded-md bg-danger-50 px-3 py-2 text-sm text-danger"><AlertTriangle className="mt-0.5 h-4 w-4" />{unavailable.map((u) => u.name).join(", ")} is in maintenance / out of service and cannot be scheduled.</p>
            )}
            {conflicts.length > 0 && (
              <p className="flex items-start gap-2 rounded-md bg-warning-50 px-3 py-2 text-sm text-[#8a4b03]"><AlertTriangle className="mt-0.5 h-4 w-4" />{conflicts.map((c) => `${c.name} is currently on ${c.current_job_number}`).join("; ")}. Check the dates don&apos;t overlap.</p>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="3 · Agreed charges" description="Charged once per job, in addition to equipment hire." />
          <CardBody className="grid gap-4 sm:grid-cols-[1fr_2fr]">
            <Field label="Transport (R)" name="transport_charge" error={fe.transport_charge} hint="Suggested from machine transport rates.">
              <Input id="transport_charge" name="transport_charge" type="number" step="0.01" min={0} value={transport} onChange={(e) => { transportTouched.current = true; setTransport(Number(e.target.value)); }} />
            </Field>
            <Field label="Transport description" name="transport_description">
              <Input id="transport_description" name="transport_description" defaultValue={values.transport_description ?? ""} placeholder="e.g. Lowbed delivery & collection" />
            </Field>
            <Field label="Labour (R)" name="labour_charge" error={fe.labour_charge}>
              <Input id="labour_charge" name="labour_charge" type="number" step="0.01" min={0} defaultValue={values.labour_charge ?? 0} />
            </Field>
            <Field label="Labour description" name="labour_description">
              <Input id="labour_description" name="labour_description" defaultValue={values.labour_description ?? ""} placeholder="e.g. Banksman for 3 days" />
            </Field>
            <Field label="Other charges (R)" name="other_charges" error={fe.other_charges}>
              <Input id="other_charges" name="other_charges" type="number" step="0.01" min={0} defaultValue={values.other_charges ?? 0} />
            </Field>
            <Field label="Other charges description" name="other_charges_description">
              <Input id="other_charges_description" name="other_charges_description" defaultValue={values.other_charges_description ?? ""} placeholder="e.g. Breaker attachment" />
            </Field>
          </CardBody>
        </Card>
      </div>

      <div className="flex flex-col gap-5">
        <Card>
          <CardHeader title="Schedule" />
          <CardBody className="grid gap-4">
            <Field label="Hire type" name="hire_type">
              <Select id="hire_type" name="hire_type" value={hireType} onChange={(e) => setHireType(e.target.value)}>
                {Object.entries(HIRE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="Main operator / driver" name="operator_id" hint="Sees this job on their phone.">
              <Select id="operator_id" name="operator_id" value={operatorId} onChange={(e) => setOperatorId(e.target.value)}>
                <option value="">— Unassigned —</option>
                {operators.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start date" name="start_date" error={fe.start_date}>
                <Input id="start_date" name="start_date" type="date" defaultValue={values.start_date ?? ""} />
              </Field>
              <Field label="Start time" name="start_time" error={fe.start_time}>
                <Input id="start_time" name="start_time" type="time" defaultValue={values.start_time?.slice(0, 5) ?? "07:00"} />
              </Field>
            </div>
            <Field label="Expected end date" name="expected_end_date" error={fe.expected_end_date}>
              <Input id="expected_end_date" name="expected_end_date" type="date" defaultValue={values.expected_end_date ?? ""} />
            </Field>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="References & notes" />
          <CardBody className="grid gap-4">
            <Field label="Purchase order number" name="purchase_order_number">
              <Input id="purchase_order_number" name="purchase_order_number" defaultValue={values.purchase_order_number ?? ""} />
            </Field>
            <Field label="Customer reference" name="customer_reference">
              <Input id="customer_reference" name="customer_reference" defaultValue={values.customer_reference ?? ""} />
            </Field>
            <Field label="Notes for operator & customer" name="customer_notes" hint="Shown on the operator's job and the booking confirmation.">
              <Textarea id="customer_notes" name="customer_notes" defaultValue={values.customer_notes ?? ""} rows={2} />
            </Field>
            <Field label="Internal notes" name="internal_notes" hint="Office only.">
              <Textarea id="internal_notes" name="internal_notes" defaultValue={values.internal_notes ?? ""} rows={2} />
            </Field>
          </CardBody>
        </Card>
        <div className="flex flex-col gap-2">
          <FormMessage state={state} />
          {(!editing || values.status === "draft") && (
            <SubmitButton name="intent" value="schedule" size="lg" pendingText="Saving…">Confirm booking &amp; assign</SubmitButton>
          )}
          <SubmitButton name="intent" value={editing ? "save" : "draft"} variant={!editing || values.status === "draft" ? "outline" : "primary"} size="lg">
            {editing ? "Save changes" : "Save as draft"}
          </SubmitButton>
          <Button asChild variant="ghost"><Link href={values.id ? `/jobs/${values.id}` : "/jobs"}>Cancel</Link></Button>
        </div>
      </div>
    </ActionForm>
  );
}
