import "server-only";
import type { SupabaseServer } from "@/lib/supabase/server";
import { first } from "@/lib/utils";
import type { BillingCard, BillingDefaults, BillingEquipment, BillingJob } from "./types";

const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

/** Loads a job with everything the billing engine needs (under the caller's RLS). */
export async function loadJobBilling(supabase: SupabaseServer, jobId: string) {
  const [{ data: job }, { data: settings }] = await Promise.all([
    supabase
      .from("jobs")
      .select(
        `*, customers(id, name, vat_number, email, billing_email, contact_person),
         operators(full_name),
         job_equipment(id, equipment_id, operator_id, rate_type, rate, minimum_hours, sort_order, equipment(id, name, asset_number, equipment_type), operators(full_name)),
         job_cards(*, operators(full_name), job_card_entries(*), job_card_signatures(id, signer_type, signer_name, signed_at, comment, strokes, canvas_width, canvas_height), job_card_photos(id, category, storage_path, caption, created_at))`,
      )
      .eq("id", jobId)
      .maybeSingle(),
    supabase.from("company_settings").select("vat_rate, default_labour_rate, default_transport_rate, default_minimum_hours").eq("id", 1).maybeSingle(),
  ]);
  if (!job) return null;

  const customer = first(job.customers);
  const equipmentRows = [...(job.job_equipment ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const cardRows = [...(job.job_cards ?? [])].sort((a, b) => a.work_date.localeCompare(b.work_date));

  const billingJob: BillingJob = {
    jobNumber: job.job_number ?? "",
    hireType: job.hire_type as BillingJob["hireType"],
    customerName: customer?.name ?? null,
    siteName: job.site_name,
    purchaseOrderNumber: job.purchase_order_number,
    transportCharge: Number(job.transport_charge),
    transportDescription: job.transport_description,
    labourCharge: Number(job.labour_charge),
    labourDescription: job.labour_description,
    otherCharges: Number(job.other_charges),
    otherChargesDescription: job.other_charges_description,
  };

  const equipment: BillingEquipment[] = equipmentRows.map((je) => {
    const e = first(je.equipment);
    return {
      jobEquipmentId: je.id,
      equipmentId: je.equipment_id,
      name: e?.name ?? "Equipment",
      assetNumber: e?.asset_number ?? "",
      rateType: je.rate_type,
      rate: Number(je.rate),
      minimumHours: Number(je.minimum_hours),
    };
  });

  const cards: BillingCard[] = cardRows.map((c) => ({
    id: c.id,
    cardNumber: c.card_number ?? "",
    workDate: c.work_date,
    status: c.status,
    startTime: c.start_time,
    finishTime: c.finish_time,
    breakMinutes: c.break_minutes,
    totalHours: num(c.total_hours),
    hasCustomerSignature: (c.job_card_signatures ?? []).some((s) => s.signer_type === "customer"),
    hasOperatorSignature: (c.job_card_signatures ?? []).some((s) => s.signer_type === "operator"),
    entries: [...(c.job_card_entries ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((en) => ({
        id: en.id,
        entryType: en.entry_type,
        jobEquipmentId: en.job_equipment_id,
        equipmentId: en.equipment_id,
        description: en.description,
        meterStart: num(en.meter_start),
        meterFinish: num(en.meter_finish),
        hours: num(en.hours),
        quantity: num(en.quantity),
        loads: en.loads,
        unit: en.unit,
      })),
  }));

  const defaults: BillingDefaults = {
    vatRate: Number(settings?.vat_rate ?? 15),
    labourRate: Number(settings?.default_labour_rate ?? 0),
    transportRate: Number(settings?.default_transport_rate ?? 0),
  };

  return { job, customer, equipmentRows, cardRows, billingJob, equipment, cards, defaults };
}

export type JobBilling = NonNullable<Awaited<ReturnType<typeof loadJobBilling>>>;
