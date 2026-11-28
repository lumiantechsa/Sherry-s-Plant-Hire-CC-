"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertUser, ADMIN } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, validationError, type ActionState } from "@/lib/action-state";
import { extFor, validateUpload } from "@/lib/storage";
import { formToObject, zBool, zEmail, zInt, zMoney, zRequired, zText } from "@/lib/validation";

const sections = {
  company: z.object({
    company_name: zRequired("Company name", 120),
    tagline: zRequired("Tagline", 160),
    address: zText(500),
    phone: zText(40),
    email: zEmail(),
    website: zText(120),
    vat_number: zText(40),
    registration_number: zText(60),
    depot_location: zRequired("Yard / depot name", 120),
  }),
  rates: z.object({
    vat_rate: z.preprocess((v) => Number(v), z.number().min(0).max(100)),
    default_hourly_rate: zMoney("Default hourly rate"),
    default_daily_rate: zMoney("Default daily rate"),
    default_transport_rate: zMoney("Transport rate"),
    default_labour_rate: zMoney("Labour rate"),
    default_minimum_hours: z.preprocess((v) => Number(v || 0), z.number().min(0).max(24)),
  }),
  invoice: z.object({
    invoice_prefix: zRequired("Invoice prefix", 12).pipe(z.string().regex(/^[A-Za-z0-9-]+$/, "Letters, numbers and dashes only")),
    invoice_next_number: zInt("Next invoice number", 1, 99_999_999),
    invoice_number_padding: zInt("Number padding", 1, 10),
    job_prefix: zRequired("Job prefix", 12).pipe(z.string().regex(/^[A-Za-z0-9-]+$/, "Letters, numbers and dashes only")),
    job_card_prefix: zRequired("Job card prefix", 12).pipe(z.string().regex(/^[A-Za-z0-9-]+$/, "Letters, numbers and dashes only")),
    payment_terms_days: zInt("Payment terms", 0, 365),
    bank_name: zText(80),
    bank_account_name: zText(120),
    bank_account_number: zText(40),
    bank_branch_code: zText(20),
    bank_account_type: zText(40),
    invoice_footer: zText(300),
    invoice_terms: zText(2000),
  }),
  email: z.object({
    email_from_name: zRequired("Sender name", 80),
    email_reply_to: zEmail("Reply-to"),
    allow_financial_emails: zBool(),
    auto_send_invoice_on_approval: zBool(),
    ai_enabled: zBool(),
  }),
} as const;
export type SettingsSection = keyof typeof sections;

export async function saveSettings(section: SettingsSection, _prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await assertUser(ADMIN);
    const schema = sections[section];
    if (!schema) return { error: "Unknown section" };
    const parsed = schema.safeParse(formToObject(formData));
    if (!parsed.success) return validationError(parsed.error);
    const values = parsed.data as Record<string, unknown>;
    if (section === "email" && !values.allow_financial_emails) values.auto_send_invoice_on_approval = false;
    const supabase = await createClient();
    const { error } = await supabase.from("company_settings").update({ ...values, updated_by: user.id }).eq("id", 1);
    if (error) return { error: friendlyError(error) };
    revalidatePath("/", "layout");
    return { ok: true, message: "Settings saved" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function uploadLogo(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertUser(ADMIN);
    const file = formData.get("logo");
    const invalid = validateUpload(file, ["image/png", "image/jpeg", "image/webp", "image/svg+xml"], 2 * 1048576);
    if (invalid) return { error: invalid };
    const f = file as File;
    const supabase = await createClient();
    const path = `logo-${Date.now()}.${f.type === "image/svg+xml" ? "svg" : extFor(f.type)}`;
    const { error: upErr } = await supabase.storage.from("branding").upload(path, f, { contentType: f.type });
    if (upErr) return { error: friendlyError(upErr) };
    const { data: prev } = await supabase.from("company_settings").select("logo_path").eq("id", 1).single();
    const { error } = await supabase.from("company_settings").update({ logo_path: path }).eq("id", 1);
    if (error) return { error: friendlyError(error) };
    if (prev?.logo_path) await supabase.storage.from("branding").remove([prev.logo_path]);
    revalidatePath("/", "layout");
    return { ok: true, message: "Logo updated. PNG or JPG logos also appear on PDFs." };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function removeLogo(): Promise<ActionState> {
  try {
    await assertUser(ADMIN);
    const supabase = await createClient();
    const { data: prev } = await supabase.from("company_settings").select("logo_path").eq("id", 1).single();
    await supabase.from("company_settings").update({ logo_path: null }).eq("id", 1);
    if (prev?.logo_path) await supabase.storage.from("branding").remove([prev.logo_path]);
    revalidatePath("/", "layout");
    return { ok: true, message: "Logo removed" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}
