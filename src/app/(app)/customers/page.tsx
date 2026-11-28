import Link from "next/link";
import type { Metadata } from "next";
import { Building2, Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { escapeFilterValue } from "@/lib/utils";
import { formatDate, formatMoney } from "@/lib/format";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; show?: string }> }) {
  const user = await requireUser(STAFF);
  const { q = "", show = "active" } = await searchParams;
  const supabase = await createClient();

  let query = supabase.from("customers").select("id, name, contact_person, phone, email, is_active, payment_terms_days").order("name");
  if (show !== "all") query = query.eq("is_active", true);
  const term = escapeFilterValue(q);
  if (term) query = query.or(`name.ilike.%${term}%,contact_person.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%`);
  const [{ data: customers }, { data: summaries }] = await Promise.all([query, supabase.from("customer_summary").select("*")]);
  const summary = new Map((summaries ?? []).map((s) => [s.id, s]));
  const showMoney = user.role === "admin";

  return (
    <div>
      <PageHeader
        title="Customers"
        subtitle={`${customers?.length ?? 0} customers`}
        actions={
          <Button asChild>
            <Link href="/customers/new"><Plus /> New customer</Link>
          </Button>
        }
      />
      <Card>
        <form className="flex flex-wrap gap-2 border-b border-line p-3 sm:px-5">
          <Input name="q" defaultValue={q} placeholder="Search name, contact, email, phone…" className="max-w-sm" />
          <Select name="show" defaultValue={show} className="w-40">
            <option value="active">Active only</option>
            <option value="all">Include archived</option>
          </Select>
          <Button type="submit" variant="dark">Filter</Button>
        </form>
        {!customers?.length ? (
          <EmptyState icon={Building2} title="No customers found" description="Add your first customer to start booking jobs." />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Customer</TH>
                <TH>Contact</TH>
                <TH>Phone</TH>
                <TH className="text-right">Active jobs</TH>
                <TH className="text-right">Total jobs</TH>
                {showMoney && <TH className="text-right">Total invoiced</TH>}
                {showMoney && <TH className="text-right">Outstanding</TH>}
                <TH>Last job</TH>
              </tr>
            </THead>
            <TBody>
              {customers.map((c) => {
                const s = summary.get(c.id);
                return (
                  <TR key={c.id}>
                    <TD>
                      <Link href={`/customers/${c.id}`} className="font-semibold text-ink hover:underline">{c.name}</Link>
                      {!c.is_active && <Badge className="ml-2">Archived</Badge>}
                    </TD>
                    <TD className="text-muted">{c.contact_person ?? "—"}</TD>
                    <TD className="text-muted">{c.phone ?? "—"}</TD>
                    <TD className="text-right tabular">{s?.active_jobs ?? 0}</TD>
                    <TD className="text-right tabular">{s?.total_jobs ?? 0}</TD>
                    {showMoney && <TD className="text-right tabular">{formatMoney(s?.total_invoiced)}</TD>}
                    {showMoney && (
                      <TD className={`text-right tabular ${Number(s?.outstanding) > 0 ? "font-semibold text-warning" : "text-muted"}`}>{formatMoney(s?.outstanding)}</TD>
                    )}
                    <TD className="text-muted">{formatDate(s?.last_job_date)}</TD>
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
