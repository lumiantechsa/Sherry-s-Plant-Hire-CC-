"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, validationError, type ActionState } from "@/lib/action-state";
import { isRedirectError } from "@/lib/redirect";
import { formToObject, zEmail, zInt, zOptNumber, zOptUuid, zRequired, zText, zUuid } from "@/lib/validation";

const customerSchema = z.object({
  id: zOptUuid(),
  name: zRequired("Company / customer name", 200),
  contact_person: zText(120),
  phone: zText(40),
  email: zEmail(),
  billing_email: zEmail("Billing email"),
  vat_number: zText(40),
  registration_number: zText(60),
  address: zText(500),
  billing_address: zText(500),
  payment_terms_days: z.preprocess((v) => (v === "" || v == null ? null : v), zInt("Payment terms", 0, 365).nullable()),
  default_transport_rate: zOptNumber("Default transport rate"),
  notes: zText(4000),
});

export async function saveCustomer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await assertUser(STAFF);
    const parsed = customerSchema.safeParse(formToObject(formData));
    if (!parsed.success) return validationError(parsed.error);
    const { id, ...values } = parsed.data;
    const supabase = await createClient();
    let customerId = id;
    if (id) {
      const { error } = await supabase.from("customers").update(values).eq("id", id);
      if (error) return { error: friendlyError(error) };
    } else {
      const { data, error } = await supabase.from("customers").insert({ ...values, created_by: user.id }).select("id").single();
      if (error) return { error: friendlyError(error) };
      customerId = data.id;
    }
    revalidatePath("/customers");
    redirect(`/customers/${customerId}`);
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: friendlyError(e) };
  }
}

export async function setCustomerActive(id: string, active: boolean): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const supabase = await createClient();
    const { error } = await supabase.from("customers").update({ is_active: active }).eq("id", z.uuid().parse(id));
    if (error) return { error: friendlyError(error) };
    revalidatePath(`/customers/${id}`);
    return { message: active ? "Customer re-activated" : "Customer archived" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

const siteSchema = z.object({
  id: zOptUuid(),
  customer_id: zUuid("Customer"),
  name: zRequired("Site name", 200),
  address: zText(500),
  contact_person: zText(120),
  contact_phone: zText(40),
  notes: zText(2000),
});

export async function saveSite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const parsed = siteSchema.safeParse(formToObject(formData));
    if (!parsed.success) return validationError(parsed.error);
    const { id, ...values } = parsed.data;
    const supabase = await createClient();
    const { error } = id
      ? await supabase.from("customer_sites").update(values).eq("id", id)
      : await supabase.from("customer_sites").insert(values);
    if (error) return { error: friendlyError(error) };
    revalidatePath(`/customers/${values.customer_id}`);
    return { ok: true, message: id ? "Site updated" : "Site added" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function setSiteActive(id: string, customerId: string, active: boolean): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const supabase = await createClient();
    const { error } = await supabase.from("customer_sites").update({ is_active: active }).eq("id", z.uuid().parse(id));
    if (error) return { error: friendlyError(error) };
    revalidatePath(`/customers/${customerId}`);
    return { message: "Site updated" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}
