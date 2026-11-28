import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/format";
import { JobForm } from "../job-form";
import { loadJobFormData } from "../form-data";

export const metadata: Metadata = { title: "New job" };

export default async function NewJobPage({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  await requireUser(STAFF);
  const { customer } = await searchParams;
  const supabase = await createClient();
  const data = await loadJobFormData(supabase);
  const preset = data.customers.find((c) => c.id === customer);
  return (
    <div>
      <PageHeader title="New hire job" subtitle="Book the plant, assign the operator — the digital job card is created when work starts." back={{ href: "/jobs", label: "Jobs" }} />
      <JobForm
        {...data}
        values={{
          customer_id: preset?.id,
          contact_person: preset?.contact_person,
          contact_phone: preset?.phone,
          hire_type: "wet",
          start_date: todayISO(1),
          start_time: "07:00",
        }}
      />
    </div>
  );
}
