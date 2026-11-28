import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { aiConfigured } from "@/lib/ai/openai";
import { first } from "@/lib/utils";
import { ImportWizard } from "./import-wizard";

export const metadata: Metadata = { title: "Import paper job card" };

export default async function ImportPage() {
  await requireUser(STAFF);
  const supabase = await createClient();
  const [{ data: jobs }, { data: s }] = await Promise.all([
    supabase
      .from("jobs")
      .select("id, job_number, site_name, customers(name), job_equipment(id, sort_order, equipment(name, asset_number, registration_number))")
      .in("status", ["scheduled", "active", "completed"])
      .order("start_date", { ascending: false }),
    supabase.from("company_settings").select("ai_enabled").eq("id", 1).single(),
  ]);
  const options = (jobs ?? []).map((j) => ({
    id: j.id,
    job_number: j.job_number ?? "",
    customer_name: first(j.customers)?.name ?? "",
    site_name: j.site_name,
    equipment: [...j.job_equipment].sort((a, b) => a.sort_order - b.sort_order).map((je) => {
      const e = first(je.equipment);
      return { job_equipment_id: je.id, name: e?.name ?? "", asset_number: e?.asset_number ?? "", registration: e?.registration_number ?? null };
    }),
  }));
  return (
    <div>
      <PageHeader title="Import paper job card" subtitle="Bring old paper / Excel job cards into the system without retyping everything." back={{ href: "/job-cards", label: "Job cards" }} />
      <ImportWizard jobs={options} aiReady={aiConfigured() && Boolean(s?.ai_enabled)} />
    </div>
  );
}
