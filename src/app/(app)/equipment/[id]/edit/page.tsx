import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EquipmentForm } from "../../equipment-form";

export const metadata: Metadata = { title: "Edit equipment" };

export default async function EditEquipmentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(STAFF);
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: equipment }, { data: operators }] = await Promise.all([
    supabase.from("equipment").select("*").eq("id", id).maybeSingle(),
    supabase.from("operators").select("id, full_name").eq("is_active", true).order("full_name"),
  ]);
  if (!equipment) notFound();
  return (
    <div>
      <PageHeader title={`Edit ${equipment.name}`} back={{ href: `/equipment/${id}`, label: equipment.asset_number }} />
      <EquipmentForm equipment={equipment} operators={operators ?? []} />
    </div>
  );
}
