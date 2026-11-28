"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionState } from "@/lib/action-state";
import { aiConfigured } from "@/lib/ai/openai";
import { extractJobCard, type ExtractedCard } from "@/lib/ai/extract-job-card";
import { rateLimit } from "@/lib/rate-limit";
import { extFor, validateUpload } from "@/lib/storage";

/** Step 1: store the scan privately and let AI read it. Nothing is saved to job cards yet. */
export async function extractPaperJobCard(formData: FormData): Promise<{ error?: string; data?: ExtractedCard; filePath?: string }> {
  try {
    const user = await assertUser(STAFF);
    if (!aiConfigured()) return { error: "AI is not configured (OPENAI_API_KEY). Capture the card manually below instead." };
    const supabase = await createClient();
    const { data: s } = await supabase.from("company_settings").select("ai_enabled").eq("id", 1).single();
    if (!s?.ai_enabled) return { error: "AI assistance is switched off in Settings." };
    if (!rateLimit(`ai-extract:${user.id}`, 10, 10 * 60_000).ok) return { error: "Too many scans — please wait a few minutes." };
    const file = formData.get("file");
    const invalid = validateUpload(file, ["image/jpeg", "image/png", "image/webp"], 10 * 1048576);
    if (invalid) return { error: invalid };
    const f = file as File;
    const bytes = Buffer.from(await f.arrayBuffer());
    const path = `${user.id}/${crypto.randomUUID()}.${extFor(f.type)}`;
    const { error: upErr } = await supabase.storage.from("imports").upload(path, bytes, { contentType: f.type });
    if (upErr) return { error: friendlyError(upErr) };
    const data = await extractJobCard(bytes.toString("base64"), f.type);
    return { data, filePath: path };
  } catch (e) {
    console.error("[import] extraction failed", e);
    return { error: "Could not read the job card. Try a clearer, well-lit photo, or capture it manually." };
  }
}

const saveSchema = z.object({
  job_id: z.uuid("Choose the job this card belongs to"),
  work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the work date"),
  start_time: z.string().regex(/^\d{2}:\d{2}$/, "Enter a start time"),
  finish_time: z.string().regex(/^\d{2}:\d{2}$/, "Enter a finish time"),
  break_minutes: z.coerce.number().int().min(0).max(720),
  site_notes: z.string().trim().max(2000),
  customer_signed_name: z.string().trim().max(120),
  file_path: z.string().max(300).nullable(),
  is_final: z.boolean(),
  machines: z.array(z.object({ job_equipment_id: z.uuid(), meter_start: z.number().nullable(), meter_finish: z.number().nullable(), hours: z.number().min(0).max(48).nullable(), loads: z.number().int().min(0).nullable() })).max(20),
  extras: z.array(z.object({ entry_type: z.enum(["transport", "labour", "additional"]), description: z.string().trim().min(1).max(200), quantity: z.number().min(0).max(100000) })).max(30),
});

/** Step 2: after staff review, create the job card as submitted (source = imported). */
export async function saveImportedJobCard(payload: z.input<typeof saveSchema>): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const parsed = saveSchema.safeParse(payload);
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the reviewed values" };
    const v = parsed.data;
    const supabase = await createClient();
    const { data: existing } = await supabase.from("job_cards").select("id").eq("job_id", v.job_id).eq("work_date", v.work_date).maybeSingle();
    if (existing) return { error: "A job card already exists for this job on that date." };
    const { data: cardId, error } = await supabase.rpc("open_job_card", { p_job_id: v.job_id, p_work_date: v.work_date });
    if (error) return { error: friendlyError(error) };
    const notes = [v.site_notes, v.customer_signed_name ? `Paper card signed by ${v.customer_signed_name}.` : "Paper card — no customer signature captured."].filter(Boolean).join("\n");
    const { error: e1 } = await supabase
      .from("job_cards")
      .update({ start_time: v.start_time, finish_time: v.finish_time, break_minutes: v.break_minutes, site_notes: notes, source: "imported", import_file_path: v.file_path })
      .eq("id", cardId);
    if (e1) return { error: friendlyError(e1) };
    const { data: entries } = await supabase.from("job_card_entries").select("id, job_equipment_id").eq("job_card_id", cardId);
    for (const m of v.machines) {
      const entry = entries?.find((e) => e.job_equipment_id === m.job_equipment_id);
      if (!entry) continue;
      const hours = m.meter_start != null && m.meter_finish != null ? m.meter_finish - m.meter_start : m.hours;
      await supabase.from("job_card_entries").update({ meter_start: m.meter_start, meter_finish: m.meter_finish, hours, loads: m.loads }).eq("id", entry.id);
    }
    if (v.extras.length) {
      await supabase.from("job_card_entries").insert(v.extras.map((x, i) => ({ job_card_id: cardId, entry_type: x.entry_type, description: x.description, quantity: x.quantity, unit: x.entry_type === "labour" ? "hours" : x.entry_type === "transport" ? "loads" : "item", sort_order: 100 + i })));
    }
    // Staff-captured paper card goes straight to "submitted" for normal review.
    await supabase.from("job_cards").update({ status: "submitted", submitted_at: new Date().toISOString(), locked: true }).eq("id", cardId);
    if (v.is_final) {
      await supabase.from("jobs").update({ status: "awaiting_approval", actual_completion_date: v.work_date }).eq("id", v.job_id).in("status", ["scheduled", "active", "completed"]);
    }
    revalidatePath("/job-cards");
    return { ok: true, redirectTo: `/job-cards/${cardId}`, message: "Imported job card saved" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}
