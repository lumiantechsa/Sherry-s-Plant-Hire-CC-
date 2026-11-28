import type { Metadata } from "next";
import { FileSpreadsheet, FileText, Users, PlugZap } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/app/form";
import { requireUser, STAFF } from "@/lib/auth";
import { getAccountingProvider, listAccountingProviders } from "@/lib/accounting";
import { INVOICE_STATUS, INVOICE_STATUSES } from "@/lib/constants";
import { PaymentImportForm } from "./import-form";

export const metadata: Metadata = { title: "Export for accounting" };

export default async function ExportPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; status?: string; customer?: string }> }) {
  const user = await requireUser(STAFF);
  const sp = await searchParams;
  const provider = getAccountingProvider();

  return (
    <div className="max-w-5xl">
      <PageHeader title="Export for accounting" subtitle="Approved invoices and customers, ready for your accounting software." back={{ href: "/invoices", label: "Invoices" }} />
      <Card className="mb-5">
        <CardBody className="flex items-start gap-3 text-sm">
          <PlugZap className="mt-0.5 h-5 w-5 text-brand-dark" />
          <div>
            <p className="font-semibold">Connection: {provider.label}</p>
            <p className="text-muted">
              {provider.description} The accounting connection is modular — once the accounting package is confirmed a live integration can be added
              without changing how invoices are produced. Available: {listAccountingProviders().map((p) => p.label).join(", ")}.
            </p>
          </div>
        </CardBody>
      </Card>

      <form action="/api/accounting/export" method="get" className="grid gap-5 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader title="Invoices" description="Only approved (numbered) invoices are exported. Drafts and cancelled invoices are excluded." />
          <CardBody className="grid gap-4 sm:grid-cols-4">
            <input type="hidden" name="type" value="invoices" />
            {sp.customer && <input type="hidden" name="customer" value={sp.customer} />}
            <Field label="From (invoice date)"><Input type="date" name="from" defaultValue={sp.from} /></Field>
            <Field label="To"><Input type="date" name="to" defaultValue={sp.to} /></Field>
            <Field label="Status">
              <Select name="status" defaultValue={sp.status ?? ""}>
                <option value="">All approved</option>
                <option value="outstanding">Outstanding</option>
                {INVOICE_STATUSES.filter((s) => !["draft", "awaiting_approval", "cancelled"].includes(s)).map((s) => <option key={s} value={s}>{INVOICE_STATUS[s].label}</option>)}
              </Select>
            </Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium">
              <input type="checkbox" name="mark" value="1" defaultChecked className="h-4 w-4 accent-[#1f2328]" /> Mark as exported
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-4">
              <Button type="submit" name="format" value="csv" variant="primary"><FileSpreadsheet /> Download CSV (invoice lines)</Button>
              <Button type="submit" name="format" value="pdf" variant="outline"><FileText /> Download PDF register</Button>
            </div>
          </CardBody>
        </Card>
      </form>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Customers" description="Customer master list for setting up accounts." />
          <CardBody>
            <Button asChild variant="outline"><a href="/api/accounting/export?type=customers"><Users /> Download customers CSV</a></Button>
          </CardBody>
        </Card>
        {user.role === "admin" && (
          <Card>
            <CardHeader title="Import payment status" description="Update paid / partially paid from your accounting system." />
            <CardBody><PaymentImportForm /></CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}
