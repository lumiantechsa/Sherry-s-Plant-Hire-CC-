import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { CustomerForm } from "../../customer-form";

export const metadata: Metadata = { title: "Edit customer" };

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(STAFF);
  const { id } = await params;
  const db = await createClient();
  const { data: customer } = await db.from("customers").select("*").eq("id", id).maybeSingle();
  if (!customer) notFound();
  return (
    <div>
      <PageHeader title={`Edit ${customer.name}`} back={{ href: `/customers/${id}`, label: customer.name }} />
      <CustomerForm customer={customer} />
    </div>
  );
}
