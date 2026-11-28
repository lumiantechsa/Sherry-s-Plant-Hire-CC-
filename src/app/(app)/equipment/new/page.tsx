import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EquipmentForm } from "../equipment-form";

export const metadata: Metadata = { title: "Add equipment" };

export default async function NewEquipmentPage() {
  await requireUser(STAFF);
  const supabase = await createClient();
  const { data: operators } = await supabase.from("operators").select("id, full_name").eq("is_active", true).order("full_name");
  return (
    <div>
      <PageHeader title="Add equipment" back={{ href: "/equipment", label: "Plant register" }} />
      <EquipmentForm operators={operators ?? []} />
    </div>
  );
}
