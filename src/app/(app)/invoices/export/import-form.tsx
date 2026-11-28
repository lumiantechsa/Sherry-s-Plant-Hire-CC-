"use client";
import { useActionState } from "react";
import { importPayments } from "@/lib/actions/invoices";
import { ActionForm, Field, FormMessage, SubmitButton } from "@/components/app/form";
import { Input } from "@/components/ui/input";

export function PaymentImportForm() {
  const [state, action, actionPending] = useActionState(importPayments, undefined);
  return (
    <ActionForm action={action} pending={actionPending} className="grid gap-3">
      <Field label="Payment status CSV" hint="Columns: InvoiceNumber, AmountPaid, PaidDate (YYYY-MM-DD). Amount is the total paid to date.">
        <Input type="file" name="file" accept=".csv,text/csv" required className="h-auto py-1.5" />
      </Field>
      <FormMessage state={state} />
      <SubmitButton variant="dark" pendingText="Importing…">Import payments</SubmitButton>
    </ActionForm>
  );
}
