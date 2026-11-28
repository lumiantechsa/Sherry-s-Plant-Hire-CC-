import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { JobForm } from "../../job-form";
import { loadJobFormData } from "../../form-data";

export const metadata: Metadata = { title: "Edit job" };

export default async function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(STAFF);
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: job }, data] = await Promise.all([
    supabase.from("jobs").select("*, job_equipment(*)").eq("id", id).maybeSingle(),
    loadJobFormData(supabase),
  ]);
  if (!job) notFound();
  if (["invoiced", "cancelled"].includes(job.status)) redirect(`/jobs/${id}`);
  // Include the job's own customer even if archived
  if (!data.customers.some((c) => c.id === job.customer_id)) {
    const { data: c } = await supabase.from("customers").select("id, name, contact_person, phone, default_transport_rate").eq("id", job.customer_id).single();
    if (c) data.customers.unshift(c);
  }
  return (
    <div>
      <PageHeader title={`Edit ${job.job_number}`} back={{ href: `/jobs/${id}`, label: job.job_number ?? "Job" }} />
      <JobForm
        {...data}
        values={{
          ...job,
          transport_charge: Number(job.transport_charge),
          labour_charge: Number(job.labour_charge),
          other_charges: Number(job.other_charges),
          equipment: [...job.job_equipment]
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((je) => ({ key: je.id, equipment_id: je.equipment_id, operator_id: je.operator_id, rate_type: je.rate_type, rate: Number(je.rate), minimum_hours: Number(je.minimum_hours) })),
        }}
      />
    </div>
  );
}
