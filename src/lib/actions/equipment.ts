"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, validationError, type ActionState } from "@/lib/action-state";
import { isRedirectError } from "@/lib/redirect";
import { EQUIPMENT_STATUSES } from "@/lib/constants";
import { extFor, IMAGE_TYPES, validateUpload } from "@/lib/storage";
import { formToObject, zMoney, zOptNumber, zOptUuid, zRequired, zText, zUuid } from "@/lib/validation";

const equipmentSchema = z.object({
  id: zOptUuid(),
  asset_number: zRequired("Asset number", 40),
  name: zRequired("Equipment name", 120),
  equipment_type: zRequired("Equipment type", 60),
  make: zText(60),
  model: zText(60),
  year: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(1950).max(2100).nullable()),
  registration_number: zText(30),
  serial_number: zText(60),
  hourly_rate: zMoney("Hourly rate"),
  daily_rate: zMoney("Daily rate"),
  weekly_rate: zMoney("Weekly rate"),
  transport_rate: zMoney("Transport rate"),
  current_location: zText(200),
  meter_reading: zOptNumber("Hour meter", 1_000_000),
  default_operator_id: zOptUuid(),
  notes: zText(4000),
  status: z.enum(["available", "maintenance", "out_of_service"]).optional(),
});

export async function saveEquipment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await assertUser(STAFF);
    const parsed = equipmentSchema.safeParse(formToObject(formData));
    if (!parsed.success) return validationError(parsed.error);
    const { id, status, ...values } = parsed.data;
    values.asset_number = values.asset_number.toUpperCase();
    const supabase = await createClient();
    let equipmentId = id;
    if (id) {
      const { error } = await supabase.from("equipment").update(values).eq("id", id);
      if (error) return { error: friendlyError(error) };
    } else {
      const { data, error } = await supabase
        .from("equipment")
        .insert({ ...values, status: status ?? "available", created_by: user.id })
        .select("id")
        .single();
      if (error) return { error: friendlyError(error) };
      equipmentId = data.id;
    }
    const photo = formData.get("photo");
    if (photo instanceof File && photo.size > 0) {
      const err = await storePhoto(equipmentId!, photo);
      if (err) return { error: `Saved, but photo upload failed: ${err}` };
    }
    revalidatePath("/equipment");
    redirect(`/equipment/${equipmentId}`);
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: friendlyError(e) };
  }
}

async function storePhoto(equipmentId: string, file: File): Promise<string | null> {
  const invalid = validateUpload(file, IMAGE_TYPES.filter((t) => t !== "image/heic"), 10 * 1048576);
  if (invalid) return invalid;
  const supabase = await createClient();
  const path = `${equipmentId}/${crypto.randomUUID()}.${extFor(file.type)}`;
  const { error } = await supabase.storage.from("equipment").upload(path, file, { contentType: file.type });
  if (error) return friendlyError(error);
  const { data: prev } = await supabase.from("equipment").select("photo_path").eq("id", equipmentId).single();
  await supabase.from("equipment").update({ photo_path: path }).eq("id", equipmentId);
  if (prev?.photo_path) await supabase.storage.from("equipment").remove([prev.photo_path]);
  return null;
}

const statusSchema = z.object({
  id: zUuid("Equipment"),
  status: z.enum(EQUIPMENT_STATUSES as [string, ...string[]]),
  reason: zText(300),
});

export async function changeEquipmentStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const parsed = statusSchema.safeParse(formToObject(formData));
    if (!parsed.success) return validationError(parsed.error);
    const { id, status, reason } = parsed.data;
    if ((status === "maintenance" || status === "out_of_service") && !reason) {
      return { error: "Give a reason for maintenance / out of service (e.g. 250-hour service)." };
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("set_equipment_status", {
      p_equipment_id: id,
      p_status: status as "available",
      p_reason: reason ?? "",
    });
    if (error) return { error: friendlyError(error) };
    revalidatePath(`/equipment/${id}`);
    revalidatePath("/equipment");
    return { ok: true, message: "Status updated" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

const rateSchema = z.object({
  equipment_id: zUuid("Equipment"),
  customer_id: zUuid("Customer"),
  hourly_rate: zOptNumber("Hourly rate"),
  daily_rate: zOptNumber("Daily rate"),
  weekly_rate: zOptNumber("Weekly rate"),
  transport_rate: zOptNumber("Transport rate"),
  notes: zText(200),
});

export async function saveCustomerRate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const parsed = rateSchema.safeParse(formToObject(formData));
    if (!parsed.success) return validationError(parsed.error);
    const v = parsed.data;
    if (v.hourly_rate == null && v.daily_rate == null && v.weekly_rate == null && v.transport_rate == null) {
      return { error: "Enter at least one negotiated rate." };
    }
    const supabase = await createClient();
    const { error } = await supabase.from("equipment_rates").upsert(v, { onConflict: "equipment_id,customer_id" });
    if (error) return { error: friendlyError(error) };
    revalidatePath(`/equipment/${v.equipment_id}`);
    return { ok: true, message: "Negotiated rate saved" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function deleteCustomerRate(id: string, equipmentId: string): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const supabase = await createClient();
    const { error } = await supabase.from("equipment_rates").delete().eq("id", z.uuid().parse(id));
    if (error) return { error: friendlyError(error) };
    revalidatePath(`/equipment/${equipmentId}`);
    return { message: "Rate removed" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function setEquipmentActive(id: string, active: boolean): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const supabase = await createClient();
    const { error } = await supabase.from("equipment").update({ is_active: active }).eq("id", z.uuid().parse(id));
    if (error) return { error: friendlyError(error) };
    revalidatePath(`/equipment/${id}`);
    return { message: active ? "Re-activated" : "Retired from the register" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}
