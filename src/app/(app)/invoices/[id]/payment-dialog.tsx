"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Banknote, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/app/form";
import { recordPayment } from "@/lib/actions/invoices";
import { formatMoney } from "@/lib/format";

export function PaymentDialog({ invoiceId, total, paid, today }: { invoiceId: string; total: number; paid: number; today: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [amount, setAmount] = React.useState(String(total));
  const [date, setDate] = React.useState(today);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline"><Banknote /> Record payment</Button></DialogTrigger>
      <DialogContent title="Record payment" description={`Invoice total ${formatMoney(total)} · paid so far ${formatMoney(paid)}`}>
        <div className="grid gap-4">
          <Field label="Total amount received to date (R)" name="pay_amount" hint="Enter the cumulative amount paid. Full amount marks the invoice Paid.">
            <Input id="pay_amount" type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Payment date" name="pay_date"><Input id="pay_date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} /></Field>
          {error && <p className="text-sm text-danger">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="success"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await recordPayment(invoiceId, Number(amount), date);
                  if (res?.error) setError(res.error);
                  else {
                    setOpen(false);
                    router.refresh();
                  }
                })
              }
            >
              {pending && <Loader2 className="animate-spin" />} Save payment
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
