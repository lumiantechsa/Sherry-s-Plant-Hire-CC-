"use client";
import { useActionState } from "react";
import Link from "next/link";
import { saveCustomer } from "@/lib/actions/customers";
import { ActionForm, Field, FormMessage, SubmitButton } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import type { Database } from "@/types/database";

type Customer = Database["public"]["Tables"]["customers"]["Row"];

export function CustomerForm({ customer }: { customer?: Customer }) {
  const [state, action, actionPending] = useActionState(saveCustomer, undefined);
  const fe = state?.fieldErrors ?? {};
  const v = customer;
  return (
    <ActionForm action={action} pending={actionPending} className="grid gap-4 lg:grid-cols-2">
      {v && <input type="hidden" name="id" value={v.id} />}
      <Card>
        <CardHeader title="Company & contact" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Company / customer name" name="name" error={fe.name} required className="sm:col-span-2">
            <Input id="name" name="name" defaultValue={v?.name} required maxLength={200} />
          </Field>
          <Field label="Contact person" name="contact_person" error={fe.contact_person}>
            <Input id="contact_person" name="contact_person" defaultValue={v?.contact_person ?? ""} />
          </Field>
          <Field label="Phone" name="phone" error={fe.phone}>
            <Input id="phone" name="phone" type="tel" defaultValue={v?.phone ?? ""} />
          </Field>
          <Field label="Email" name="email" error={fe.email}>
            <Input id="email" name="email" type="email" defaultValue={v?.email ?? ""} />
          </Field>
          <Field label="Billing email" name="billing_email" error={fe.billing_email} hint="Invoices are emailed here (falls back to email).">
            <Input id="billing_email" name="billing_email" type="email" defaultValue={v?.billing_email ?? ""} />
          </Field>
          <Field label="Address" name="address" error={fe.address} className="sm:col-span-2">
            <Textarea id="address" name="address" defaultValue={v?.address ?? ""} rows={2} />
          </Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Billing" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="VAT number" name="vat_number" error={fe.vat_number}>
            <Input id="vat_number" name="vat_number" defaultValue={v?.vat_number ?? ""} />
          </Field>
          <Field label="Company registration no." name="registration_number" error={fe.registration_number}>
            <Input id="registration_number" name="registration_number" defaultValue={v?.registration_number ?? ""} />
          </Field>
          <Field label="Payment terms (days)" name="payment_terms_days" error={fe.payment_terms_days} hint="Leave blank to use the company default.">
            <Input id="payment_terms_days" name="payment_terms_days" type="number" min={0} max={365} defaultValue={v?.payment_terms_days ?? ""} />
          </Field>
          <Field label="Default transport rate (R)" name="default_transport_rate" error={fe.default_transport_rate} hint="Pre-fills transport on new jobs.">
            <Input id="default_transport_rate" name="default_transport_rate" type="number" step="0.01" min={0} defaultValue={v?.default_transport_rate ?? ""} />
          </Field>
          <Field label="Billing address" name="billing_address" error={fe.billing_address} hint="Leave blank to use the address." className="sm:col-span-2">
            <Textarea id="billing_address" name="billing_address" defaultValue={v?.billing_address ?? ""} rows={2} />
          </Field>
          <Field label="Notes" name="notes" error={fe.notes} className="sm:col-span-2">
            <Textarea id="notes" name="notes" defaultValue={v?.notes ?? ""} rows={3} />
          </Field>
        </CardBody>
      </Card>
      <div className="flex flex-wrap items-center gap-3 lg:col-span-2">
        <SubmitButton size="lg">{v ? "Save changes" : "Create customer"}</SubmitButton>
        <Button asChild variant="outline" size="lg">
          <Link href={v ? `/customers/${v.id}` : "/customers"}>Cancel</Link>
        </Button>
        <div className="flex-1"><FormMessage state={state} /></div>
      </div>
    </ActionForm>
  );
}
