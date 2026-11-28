"use client";
import { useActionState } from "react";
import { removeLogo, saveSettings, uploadLogo, type SettingsSection } from "@/lib/actions/settings";
import { ActionButton } from "@/components/app/action-button";
import { Brand } from "@/components/app/brand";
import { ActionForm, Field, FormMessage, SubmitButton } from "@/components/app/form";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Database } from "@/types/database";

type S = Database["public"]["Tables"]["company_settings"]["Row"];

function SectionForm({ section, children, title, description }: { section: SettingsSection; children: (fe: Record<string, string[] | undefined>) => React.ReactNode; title: string; description?: string }) {
  const [state, action, actionPending] = useActionState(saveSettings.bind(null, section), undefined);
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <ActionForm action={action} pending={actionPending}>
        <CardBody className="grid gap-4 sm:grid-cols-2">{children(state?.fieldErrors ?? {})}</CardBody>
        <div className="flex items-center gap-3 border-t border-line px-5 py-3">
          <SubmitButton>Save</SubmitButton>
          <div className="flex-1"><FormMessage state={state} /></div>
        </div>
      </ActionForm>
    </Card>
  );
}

function Toggle({ name, label, hint, defaultChecked }: { name: string; label: string; hint?: string; defaultChecked: boolean }) {
  return (
    <label className="flex items-start gap-3 rounded-md border border-line p-3 sm:col-span-2">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 h-5 w-5 accent-[#1f2328]" />
      <span><span className="block text-sm font-semibold">{label}</span>{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
    </label>
  );
}

export function SettingsForms({ s, logoUrl, aiConfigured, emailConfigured }: { s: S; logoUrl: string | null; aiConfigured: boolean; emailConfigured: boolean }) {
  const [logoState, logoAction, logoActionPending] = useActionState(uploadLogo, undefined);
  const nextNumber = `${s.invoice_prefix}-${String(s.invoice_next_number).padStart(s.invoice_number_padding, "0")}`;
  return (
    <Tabs defaultValue="company">
      <TabsList className="mb-5">
        <TabsTrigger value="company">Company</TabsTrigger>
        <TabsTrigger value="rates">Rates &amp; VAT</TabsTrigger>
        <TabsTrigger value="invoice">Invoice &amp; numbering</TabsTrigger>
        <TabsTrigger value="email">Email, automation &amp; AI</TabsTrigger>
      </TabsList>

      <TabsContent value="company" className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <SectionForm section="company" title="Company details" description="Printed on invoices, job cards and emails.">
          {(fe) => (
            <>
              <Field label="Company name" name="company_name" error={fe.company_name} required><Input id="company_name" name="company_name" defaultValue={s.company_name} /></Field>
              <Field label="Tagline" name="tagline" error={fe.tagline} required><Input id="tagline" name="tagline" defaultValue={s.tagline} /></Field>
              <Field label="Address" name="address" className="sm:col-span-2"><Textarea id="address" name="address" defaultValue={s.address ?? ""} rows={2} /></Field>
              <Field label="Phone" name="phone"><Input id="phone" name="phone" defaultValue={s.phone ?? ""} /></Field>
              <Field label="Email" name="email" error={fe.email}><Input id="email" name="email" type="email" defaultValue={s.email ?? ""} /></Field>
              <Field label="Website" name="website"><Input id="website" name="website" defaultValue={s.website ?? ""} /></Field>
              <Field label="Yard / depot name" name="depot_location" hint="Returned equipment is placed here."><Input id="depot_location" name="depot_location" defaultValue={s.depot_location} /></Field>
              <Field label="VAT number" name="vat_number"><Input id="vat_number" name="vat_number" defaultValue={s.vat_number ?? ""} /></Field>
              <Field label="Registration number" name="registration_number"><Input id="registration_number" name="registration_number" defaultValue={s.registration_number ?? ""} /></Field>
            </>
          )}
        </SectionForm>
        <Card className="h-fit">
          <CardHeader title="Logo" description="Upload the official Sherry's Plant Hire logo. Until then, the name is shown as text." />
          <CardBody className="space-y-4">
            <div className="rounded-md bg-ink p-4"><Brand name={s.company_name} logoUrl={logoUrl} /></div>
            <ActionForm action={logoAction} pending={logoActionPending} className="space-y-3">
              <Input type="file" name="logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" required className="h-auto py-1.5" />
              <SubmitButton variant="dark" size="sm">Upload logo</SubmitButton>
              <FormMessage state={logoState} />
            </ActionForm>
            {logoUrl && <ActionButton variant="ghost" size="sm" action={removeLogo}>Remove logo</ActionButton>}
          </CardBody>
        </Card>
      </TabsContent>

      <TabsContent value="rates">
        <SectionForm section="rates" title="Default rates" description="Used when equipment or customers have no specific rate. Changes are audited.">
          {(fe) => (
            <>
              <Field label="VAT %" name="vat_rate" error={fe.vat_rate}><Input id="vat_rate" name="vat_rate" type="number" step="0.01" min={0} max={100} defaultValue={s.vat_rate} /></Field>
              <Field label="Minimum hours per day (hourly hire)" name="default_minimum_hours" error={fe.default_minimum_hours}><Input id="default_minimum_hours" name="default_minimum_hours" type="number" step="0.5" min={0} max={24} defaultValue={s.default_minimum_hours} /></Field>
              <Field label="Default hourly rate (R)" name="default_hourly_rate" error={fe.default_hourly_rate}><Input id="default_hourly_rate" name="default_hourly_rate" type="number" step="0.01" min={0} defaultValue={s.default_hourly_rate} /></Field>
              <Field label="Default daily rate (R)" name="default_daily_rate" error={fe.default_daily_rate}><Input id="default_daily_rate" name="default_daily_rate" type="number" step="0.01" min={0} defaultValue={s.default_daily_rate} /></Field>
              <Field label="Transport charge per load (R)" name="default_transport_rate" error={fe.default_transport_rate} hint="Default rate for extra loads captured on job cards."><Input id="default_transport_rate" name="default_transport_rate" type="number" step="0.01" min={0} defaultValue={s.default_transport_rate} /></Field>
              <Field label="Labour rate per hour (R)" name="default_labour_rate" error={fe.default_labour_rate} hint="Default rate for labour captured on job cards."><Input id="default_labour_rate" name="default_labour_rate" type="number" step="0.01" min={0} defaultValue={s.default_labour_rate} /></Field>
            </>
          )}
        </SectionForm>
      </TabsContent>

      <TabsContent value="invoice">
        <SectionForm section="invoice" title="Invoice settings" description={`Next invoice number: ${nextNumber}. Numbers are assigned only when an invoice is approved, so there are no gaps.`}>
          {(fe) => (
            <>
              <div className="grid grid-cols-3 gap-3 sm:col-span-2">
                <Field label="Invoice prefix" name="invoice_prefix" error={fe.invoice_prefix}><Input id="invoice_prefix" name="invoice_prefix" defaultValue={s.invoice_prefix} /></Field>
                <Field label="Next number" name="invoice_next_number" error={fe.invoice_next_number}><Input id="invoice_next_number" name="invoice_next_number" type="number" min={1} defaultValue={s.invoice_next_number} /></Field>
                <Field label="Digits" name="invoice_number_padding" error={fe.invoice_number_padding}><Input id="invoice_number_padding" name="invoice_number_padding" type="number" min={1} max={10} defaultValue={s.invoice_number_padding} /></Field>
              </div>
              <Field label="Job number prefix" name="job_prefix" error={fe.job_prefix} hint={`e.g. ${s.job_prefix}-2026-0001`}><Input id="job_prefix" name="job_prefix" defaultValue={s.job_prefix} /></Field>
              <Field label="Job card prefix" name="job_card_prefix" error={fe.job_card_prefix}><Input id="job_card_prefix" name="job_card_prefix" defaultValue={s.job_card_prefix} /></Field>
              <Field label="Default payment terms (days)" name="payment_terms_days" error={fe.payment_terms_days}><Input id="payment_terms_days" name="payment_terms_days" type="number" min={0} max={365} defaultValue={s.payment_terms_days} /></Field>
              <div />
              <Field label="Bank" name="bank_name"><Input id="bank_name" name="bank_name" defaultValue={s.bank_name ?? ""} /></Field>
              <Field label="Account name" name="bank_account_name"><Input id="bank_account_name" name="bank_account_name" defaultValue={s.bank_account_name ?? ""} /></Field>
              <Field label="Account number" name="bank_account_number"><Input id="bank_account_number" name="bank_account_number" defaultValue={s.bank_account_number ?? ""} /></Field>
              <Field label="Branch code" name="bank_branch_code"><Input id="bank_branch_code" name="bank_branch_code" defaultValue={s.bank_branch_code ?? ""} /></Field>
              <Field label="Account type" name="bank_account_type"><Input id="bank_account_type" name="bank_account_type" defaultValue={s.bank_account_type ?? ""} /></Field>
              <Field label="Invoice footer" name="invoice_footer"><Input id="invoice_footer" name="invoice_footer" defaultValue={s.invoice_footer ?? ""} /></Field>
              <Field label="Terms & conditions" name="invoice_terms" className="sm:col-span-2"><Textarea id="invoice_terms" name="invoice_terms" defaultValue={s.invoice_terms ?? ""} rows={3} /></Field>
            </>
          )}
        </SectionForm>
      </TabsContent>

      <TabsContent value="email">
        <SectionForm section="email" title="Email, automation & AI" description={`Email delivery: ${emailConfigured ? "configured" : "not configured (set RESEND_API_KEY and EMAIL_FROM_ADDRESS)"} · AI: ${aiConfigured ? "configured" : "not configured (set OPENAI_API_KEY)"}`}>
          {(fe) => (
            <>
              <Field label="Sender name" name="email_from_name" error={fe.email_from_name}><Input id="email_from_name" name="email_from_name" defaultValue={s.email_from_name} /></Field>
              <Field label="Reply-to email" name="email_reply_to" error={fe.email_reply_to}><Input id="email_reply_to" name="email_reply_to" type="email" defaultValue={s.email_reply_to ?? ""} /></Field>
              <Toggle name="allow_financial_emails" defaultChecked={s.allow_financial_emails} label="Allow automatic financial emails" hint="Master switch. When off, invoices are only ever emailed when someone clicks “Email invoice”." />
              <Toggle name="auto_send_invoice_on_approval" defaultChecked={s.auto_send_invoice_on_approval} label="Email invoices automatically when approved" hint="Requires the master switch above. Default: off." />
              <Toggle name="ai_enabled" defaultChecked={s.ai_enabled} label="Enable AI assistance" hint="Paper job-card reading and invoice wording suggestions. Every AI result is reviewed before it is saved." />
            </>
          )}
        </SectionForm>
      </TabsContent>
    </Tabs>
  );
}
