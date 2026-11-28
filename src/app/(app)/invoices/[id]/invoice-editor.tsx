"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field, FormMessage } from "@/components/app/form";
import { saveInvoiceDraft } from "@/lib/actions/invoices";
import type { ActionState } from "@/lib/action-state";
import { formatMoney } from "@/lib/format";
import { round2 } from "@/lib/billing/calculate";

type LineType = "equipment" | "labour" | "transport" | "additional" | "other";
interface Line { key: string; id: string | null; line_type: LineType; description: string; quantity: number; unit: string; unit_price: number }

export function InvoiceEditor({ invoice, lines: initial }: {
  invoice: { id: string; description: string | null; notes: string | null; internal_notes: string | null; due_date: string | null; vat_rate: number; purchase_order_number: string | null; billing_address: string | null };
  lines: { id: string; line_type: LineType; description: string; quantity: number; unit: string | null; unit_price: number }[];
}) {
  const router = useRouter();
  const [lines, setLines] = React.useState<Line[]>(initial.map((l) => ({ ...l, key: l.id, unit: l.unit ?? "" })));
  const [meta, setMeta] = React.useState({
    description: invoice.description ?? "",
    notes: invoice.notes ?? "",
    internal_notes: invoice.internal_notes ?? "",
    due_date: invoice.due_date ?? "",
    vat_rate: invoice.vat_rate,
    purchase_order_number: invoice.purchase_order_number ?? "",
    billing_address: invoice.billing_address ?? "",
  });
  const [state, setState] = React.useState<ActionState>();
  const [pending, start] = React.useTransition();
  const [dirty, setDirty] = React.useState(false);

  const subtotal = round2(lines.reduce((s, l) => s + round2(l.quantity * l.unit_price), 0));
  const vat = round2((subtotal * meta.vat_rate) / 100);
  const update = (key: string, patch: Partial<Line>) => {
    setDirty(true);
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };
  const save = () =>
    start(async () => {
      const res = await saveInvoiceDraft(invoice.id, { ...meta, lines: lines.map((l) => ({ id: l.id, line_type: l.line_type, description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price })) });
      setState(res);
      if (res?.ok) {
        setDirty(false);
        router.refresh();
      }
    });

  return (
    <Card className="border-brand">
      <CardHeader
        title="Edit invoice draft"
        description="Generated from the job cards. Adjust if needed — all changes are audited."
        action={<Button onClick={save} disabled={pending || !dirty}>{pending ? <Loader2 className="animate-spin" /> : <Save />} Save draft</Button>}
      />
      <CardBody className="grid gap-4 sm:grid-cols-2">
        <Field label="Description of work" className="sm:col-span-2">
          <Textarea value={meta.description} onChange={(e) => { setDirty(true); setMeta({ ...meta, description: e.target.value }); }} rows={2} maxLength={2000} />
        </Field>
        <Field label="Billing address">
          <Textarea value={meta.billing_address} onChange={(e) => { setDirty(true); setMeta({ ...meta, billing_address: e.target.value }); }} rows={2} />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="PO number"><Input value={meta.purchase_order_number} onChange={(e) => { setDirty(true); setMeta({ ...meta, purchase_order_number: e.target.value }); }} /></Field>
          <Field label="Due date"><Input type="date" value={meta.due_date} onChange={(e) => { setDirty(true); setMeta({ ...meta, due_date: e.target.value }); }} /></Field>
          <Field label="VAT %"><Input type="number" min={0} max={100} step="0.01" value={meta.vat_rate} onChange={(e) => { setDirty(true); setMeta({ ...meta, vat_rate: Number(e.target.value) }); }} /></Field>
        </div>
      </CardBody>
      <div className="overflow-x-auto border-t border-line">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-canvas/70 text-[11px] uppercase tracking-wider text-muted">
            <tr><th className="px-5 py-2 text-left">Type</th><th className="px-2 py-2 text-left">Description</th><th className="px-2 py-2 text-right">Qty</th><th className="px-2 py-2 text-left">Unit</th><th className="px-2 py-2 text-right">Rate (R)</th><th className="px-2 py-2 text-right">Amount</th><th className="px-5 py-2" /></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {lines.map((l) => (
              <tr key={l.key}>
                <td className="px-5 py-2">
                  <Select value={l.line_type} onChange={(e) => update(l.key, { line_type: e.target.value as LineType })} className="h-9 w-32" aria-label="Line type">
                    {["equipment", "transport", "labour", "additional", "other"].map((t) => <option key={t} value={t}>{t}</option>)}
                  </Select>
                </td>
                <td className="px-2 py-2"><Input value={l.description} onChange={(e) => update(l.key, { description: e.target.value })} className="h-9 min-w-[260px]" aria-label="Description" /></td>
                <td className="px-2 py-2"><Input type="number" step="0.01" min={0} value={l.quantity} onChange={(e) => update(l.key, { quantity: Number(e.target.value) })} className="h-9 w-24 text-right" aria-label="Quantity" /></td>
                <td className="px-2 py-2"><Input value={l.unit} onChange={(e) => update(l.key, { unit: e.target.value })} className="h-9 w-20" aria-label="Unit" /></td>
                <td className="px-2 py-2"><Input type="number" step="0.01" min={0} value={l.unit_price} onChange={(e) => update(l.key, { unit_price: Number(e.target.value) })} className="h-9 w-28 text-right" aria-label="Rate" /></td>
                <td className="px-2 py-2 text-right font-semibold tabular">{formatMoney(round2(l.quantity * l.unit_price))}</td>
                <td className="px-5 py-2"><Button variant="ghost" size="icon" aria-label="Remove line" onClick={() => { setDirty(true); setLines((ls) => ls.filter((x) => x.key !== l.key)); }}><Trash2 /></Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-4 border-t border-line px-5 py-3">
        <Button variant="outline" size="sm" onClick={() => { setDirty(true); setLines((ls) => [...ls, { key: crypto.randomUUID(), id: null, line_type: "other", description: "", quantity: 1, unit: "item", unit_price: 0 }]); }}>
          <Plus /> Add line
        </Button>
        <div className="w-64 space-y-1 text-sm">
          <div className="flex justify-between"><span className="text-muted">Subtotal</span><span className="tabular">{formatMoney(subtotal)}</span></div>
          <div className="flex justify-between"><span className="text-muted">VAT ({meta.vat_rate}%)</span><span className="tabular">{formatMoney(vat)}</span></div>
          <div className="flex justify-between font-display text-xl font-bold"><span>Total</span><span className="tabular">{formatMoney(subtotal + vat)}</span></div>
        </div>
      </div>
      <CardBody className="grid gap-4 border-t border-line sm:grid-cols-2">
        <Field label="Notes on invoice (customer sees)"><Textarea value={meta.notes} onChange={(e) => { setDirty(true); setMeta({ ...meta, notes: e.target.value }); }} rows={2} /></Field>
        <Field label="Internal notes"><Textarea value={meta.internal_notes} onChange={(e) => { setDirty(true); setMeta({ ...meta, internal_notes: e.target.value }); }} rows={2} /></Field>
        <div className="sm:col-span-2"><FormMessage state={state} />{dirty && <p className="mt-1 text-xs font-medium text-warning">Unsaved changes</p>}</div>
      </CardBody>
    </Card>
  );
}
