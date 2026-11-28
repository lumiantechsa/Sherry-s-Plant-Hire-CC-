import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireUser, STAFF } from "@/lib/auth";
import { CustomerForm } from "../customer-form";

export const metadata: Metadata = { title: "New customer" };

export default async function NewCustomerPage() {
  await requireUser(STAFF);
  return (
    <div>
      <PageHeader title="New customer" back={{ href: "/customers", label: "Customers" }} />
      <CustomerForm />
    </div>
  );
}
