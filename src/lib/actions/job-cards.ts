"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertUser, ADMIN, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionState } from "@/lib/action-state";
import { DOC_TYPES, extFor, validateUpload } from "@/lib/storage";
import { rateLimit } from "@/lib/rate-limit";
import { PHOTO_CATEGORIES } from "@/lib/constants";

const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:\d\d)?$/, "Use HH:MM")
  .transform((t) => t.slice(0, 5))
  .nullable();
const optNum = (max: number) => z.number().min(0).max(max).nullable();
const text = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v)).nullable();

const cardSchema = z.object({
  arrival_time: time,
  start_time: time,
  finish_time: time,
  break_minutes: z.number().int().min(0).max(720),
  travel_minutes: z.number().int().min(0).max(1440),
  fuel_litres: optNum(5000),
  fuel_notes: text(500),
  site_notes: text(2000),
  operator_comments: text(2000),
  customer_comments: text(2000),
  equipment: z
    .array(
      z.object({
        id: z.uuid(),
        meter_start: optNum(1_000_000),
        meter_finish: optNum(1_000_000),
        hours: optNum(48),
        loads: z.number().int().min(0).max(1000).nullable(),
      }),
    )
    .max(20),
  extras: z
    .array(
      z.object({
        id: z.uuid().nullable(),
        entry_type: z.enum(["transport", "labour", "additional"]),
        description: z.string().trim().min(1, "Describe each extra charge").max(200),
        quantity: z.number().min(0).max(100000),
        unit: z.string().trim().max(20),
      }),
    )
    .max(30),
});
export type JobCardPayload = z.input<typeof cardSchema>;

/** Saves operator-captured data. Locked fields are protected by database triggers. */
export async function saveJobCard(cardId: string, payload: JobCardPayload): Promise<ActionState> {
  try {
    await assertUser();
    const id = z.uuid().parse(cardId);
    const parsed = cardSchema.safeParse(payload);
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the job card" };
    const v = parsed.data;
    for (const e of v.equipment) {
      if (e.meter_start != null && e.meter_finish != null && e.meter_finish < e.meter_start) {
        return { error: "Meter finish reading cannot be lower than the start reading." };
      }
    }
    const supabase = await createClient();
    const { data: card } = await supabase.from("job_cards").select("id, status, locked").eq("id", id).maybeSingle();
    if (!card) return { error: "Job card not found" };

    const header = {
      fuel_litres: v.fuel_litres,
      fuel_notes: v.fuel_notes,
      site_notes: v.site_notes,
      operator_comments: v.operator_comments,
      customer_comments: v.customer_comments,
      ...(card.locked
        ? {}
        : { arrival_time: v.arrival_time, start_time: v.start_time, finish_time: v.finish_time, break_minutes: v.break_minutes, travel_minutes: v.travel_minutes }),
    };
    const { error } = await supabase.from("job_cards").update(header).eq("id", id);
    if (error) return { error: friendlyError(error) };

    if (!card.locked) {
      for (const e of v.equipment) {
        const hours = e.meter_start != null && e.meter_finish != null ? Math.round((e.meter_finish - e.meter_start) * 100) / 100 : e.hours;
        const { error: e2 } = await supabase
          .from("job_card_entries")
          .update({ meter_start: e.meter_start, meter_finish: e.meter_finish, hours, loads: e.loads })
          .eq("id", e.id)
          .eq("job_card_id", id);
        if (e2) return { error: friendlyError(e2) };
      }
      const { data: existing } = await supabase.from("job_card_entries").select("id").eq("job_card_id", id).neq("entry_type", "equipment");
      const keep = new Set(v.extras.map((x) => x.id).filter(Boolean));
      const remove = (existing ?? []).filter((x) => !keep.has(x.id)).map((x) => x.id);
      if (remove.length) {
        const { error: e3 } = await supabase.from("job_card_entries").delete().in("id", remove);
        if (e3) return { error: friendlyError(e3) };
      }
      for (const [i, x] of v.extras.entries()) {
        const row = { entry_type: x.entry_type, description: x.description, quantity: x.quantity, unit: x.unit || null, sort_order: 100 + i };
        const { error: e4 } = x.id
          ? await supabase.from("job_card_entries").update(row).eq("id", x.id).eq("job_card_id", id)
          : await supabase.from("job_card_entries").insert({ ...row, job_card_id: id });
        if (e4) return { error: friendlyError(e4) };
      }
    }
    revalidatePath(`/job-cards/${id}`);
    return { ok: true, message: card.locked ? "Notes saved (hours are locked after customer sign-off)" : "Job card saved" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

const signatureSchema = z.object({
  signer_type: z.enum(["customer", "operator"]),
  signer_name: z.string().trim().min(2, "Enter the signer's name").max(120),
  strokes: z.string().min(10, "Please sign in the box").max(200000).regex(/^[MLQCZmlqcz0-9 ,.-]+$/, "Invalid signature"),
  canvas_width: z.number().int().min(50).max(4000),
  canvas_height: z.number().int().min(50).max(4000),
  comment: text(500),
});

export async function signJobCard(cardId: string, payload: z.input<typeof signatureSchema>): Promise<ActionState> {
  try {
    await assertUser();
    const id = z.uuid().parse(cardId);
    const parsed = signatureSchema.safeParse(payload);
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid signature" };
    const supabase = await createClient();
    if (parsed.data.signer_type === "customer") {
      const { data: card } = await supabase.from("job_cards").select("start_time, finish_time").eq("id", id).single();
      if (!card?.start_time || !card?.finish_time) return { error: "Capture the start and finish times before the customer signs." };
    }
    const { error } = await supabase.from("job_card_signatures").insert({ job_card_id: id, ...parsed.data });
    if (error) return { error: error.code === "23505" ? "This job card has already been signed." : friendlyError(error) };
    revalidatePath(`/job-cards/${id}`);
    return { ok: true, message: parsed.data.signer_type === "customer" ? "Customer signature captured — hours are now locked" : "Operator signature captured" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

async function rpcAction(fn: () => PromiseLike<{ error: unknown }>, cardId: string, message: string): Promise<ActionState> {
  const { error } = await fn();
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/job-cards/${cardId}`);
  revalidatePath("/job-cards");
  revalidatePath("/dashboard");
  revalidatePath("/my-jobs");
  return { ok: true, message };
}

export async function clearCustomerSignature(cardId: string): Promise<ActionState> {
  try {
    await assertUser();
    const supabase = await createClient();
    const id = z.uuid().parse(cardId);
    return rpcAction(() => supabase.rpc("clear_customer_signature", { p_card_id: id }), id, "Customer signature cleared");
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function submitJobCard(cardId: string, isFinal: boolean): Promise<ActionState> {
  try {
    await assertUser();
    const supabase = await createClient();
    const id = z.uuid().parse(cardId);
    return rpcAction(() => supabase.rpc("submit_job_card", { p_card_id: id, p_is_final: Boolean(isFinal) }), id, isFinal ? "Job card submitted — job marked complete" : "Job card submitted");
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function approveJobCard(cardId: string): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const supabase = await createClient();
    const id = z.uuid().parse(cardId);
    return rpcAction(() => supabase.rpc("approve_job_card", { p_card_id: id }), id, "Job card approved");
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function returnJobCard(cardId: string, reason?: string): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const supabase = await createClient();
    const id = z.uuid().parse(cardId);
    return rpcAction(() => supabase.rpc("return_job_card", { p_card_id: id, p_reason: (reason ?? "").slice(0, 500) }), id, "Returned to operator");
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function overrideJobCard(cardId: string, reason?: string): Promise<ActionState> {
  try {
    await assertUser(ADMIN);
    const supabase = await createClient();
    const id = z.uuid().parse(cardId);
    return rpcAction(() => supabase.rpc("override_job_card", { p_card_id: id, p_reason: (reason ?? "").slice(0, 500) }), id, "Unlocked for manager edits — changes are audited");
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function relockJobCard(cardId: string): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const supabase = await createClient();
    const id = z.uuid().parse(cardId);
    return rpcAction(() => supabase.rpc("relock_job_card", { p_card_id: id }), id, "Job card locked");
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function uploadJobCardPhoto(formData: FormData): Promise<ActionState> {
  try {
    const user = await assertUser();
    if (!rateLimit(`upload:${user.id}`, 60, 10 * 60_000).ok) return { error: "Too many uploads. Please wait a few minutes." };
    const id = z.uuid().parse(formData.get("job_card_id"));
    const category = z.enum(Object.keys(PHOTO_CATEGORIES) as [string, ...string[]]).catch("site").parse(formData.get("category"));
    const caption = z.string().trim().max(200).catch("").parse(formData.get("caption") ?? "");
    const file = formData.get("file");
    const invalid = validateUpload(file, DOC_TYPES, 15 * 1048576);
    if (invalid) return { error: invalid };
    const f = file as File;
    const supabase = await createClient();
    const path = `${id}/${crypto.randomUUID()}.${extFor(f.type)}`;
    const { error: upErr } = await supabase.storage.from("job-cards").upload(path, f, { contentType: f.type });
    if (upErr) return { error: friendlyError(upErr, "Upload failed — is the job card still open?") };
    const { error } = await supabase.from("job_card_photos").insert({
      job_card_id: id,
      category: category as "site",
      storage_path: path,
      file_name: f.name.slice(0, 200),
      mime_type: f.type,
      caption: caption || null,
      uploaded_by: user.id,
    });
    if (error) {
      await supabase.storage.from("job-cards").remove([path]);
      return { error: friendlyError(error) };
    }
    revalidatePath(`/job-cards/${id}`);
    return { ok: true, message: "Photo uploaded" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function deleteJobCardPhoto(photoId: string): Promise<ActionState> {
  try {
    await assertUser();
    const supabase = await createClient();
    const { data: photo } = await supabase.from("job_card_photos").select("id, storage_path, job_card_id").eq("id", z.uuid().parse(photoId)).maybeSingle();
    if (!photo) return { error: "Photo not found" };
    const { error } = await supabase.from("job_card_photos").delete().eq("id", photo.id);
    if (error) return { error: friendlyError(error) };
    await supabase.storage.from("job-cards").remove([photo.storage_path]);
    revalidatePath(`/job-cards/${photo.job_card_id}`);
    return { ok: true, message: "Photo removed" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function emailJobCardCopy(cardId: string): Promise<ActionState> {
  try {
    const user = await assertUser(STAFF);
    if (!rateLimit(`email:${user.id}`, 30, 60 * 60_000).ok) return { error: "Email limit reached. Try again later." };
    const id = z.uuid().parse(cardId);
    const supabase = await createClient();
    const [{ loadJobCardForPdf }, { loadPdfCompany }, { renderJobCardPdf }, { jobCardEmail }, { loadEmailBrand, sendLoggedEmail }] = await Promise.all([
      import("@/lib/pdf/data"),
      import("@/lib/pdf/shared"),
      import("@/lib/pdf/job-card-pdf"),
      import("@/lib/email/templates"),
      import("@/lib/email/send"),
    ]);
    const card = await loadJobCardForPdf(supabase, id);
    if (!card) return { error: "Job card not found" };
    if (card.status === "open") return { error: "Submit the job card before sending a copy." };
    if (!card.customerEmail) return { error: "The customer has no email address." };
    const [co, brand] = await Promise.all([loadPdfCompany(supabase), loadEmailBrand(supabase)]);
    const pdf = await renderJobCardPdf(co, card);
    const { subject, html } = jobCardEmail(brand, {
      contactName: card.contactPerson,
      cardNumber: card.cardNumber,
      jobNumber: card.jobNumber,
      workDate: card.workDate,
      hours: card.totalHours != null ? `${card.totalHours.toFixed(2)} hrs` : "—",
      site: card.siteName,
    });
    const res = await sendLoggedEmail(supabase, user.id, {
      type: "job_card_copy",
      to: card.customerEmail,
      subject,
      html,
      fromName: brand.fromName,
      replyTo: brand.replyTo,
      entityType: "job_card",
      entityId: id,
      attachments: [{ filename: `${card.cardNumber}.pdf`, content: pdf }],
    });
    revalidatePath(`/job-cards/${id}`);
    if (!res.ok) return { error: `Email failed: ${res.error}` };
    return { ok: true, message: res.status === "simulated" ? `Simulated send to ${card.customerEmail}` : `Job card emailed to ${card.customerEmail}` };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}
