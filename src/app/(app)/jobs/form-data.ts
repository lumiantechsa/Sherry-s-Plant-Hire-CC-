import "server-only";
import type { SupabaseServer } from "@/lib/supabase/server";
import { first } from "@/lib/utils";

export async function loadJobFormData(supabase: SupabaseServer) {
  const [customers, sites, equipment, rates, operators, settings] = await Promise.all([
    supabase.from("customers").select("id, name, contact_person, phone, default_transport_rate").eq("is_active", true).order("name"),
    supabase.from("customer_sites").select("id, customer_id, name, address, contact_person, contact_phone").eq("is_active", true).order("name"),
    supabase
      .from("equipment")
      .select("id, name, asset_number, status, hourly_rate, daily_rate, weekly_rate, transport_rate, default_operator_id, current_job:jobs!equipment_current_job_fk(job_number)")
      .eq("is_active", true)
      .order("asset_number"),
    supabase.from("equipment_rates").select("equipment_id, customer_id, hourly_rate, daily_rate, weekly_rate, transport_rate"),
    supabase.from("operators").select("id, full_name").eq("is_active", true).order("full_name"),
    supabase.from("company_settings").select("default_minimum_hours").eq("id", 1).single(),
  ]);
  return {
    customers: customers.data ?? [],
    sites: sites.data ?? [],
    equipment: (equipment.data ?? []).map((e) => ({ ...e, current_job_number: first(e.current_job)?.job_number ?? null })),
    rates: rates.data ?? [],
    operators: operators.data ?? [],
    defaultMinimumHours: Number(settings.data?.default_minimum_hours ?? 0),
  };
}
