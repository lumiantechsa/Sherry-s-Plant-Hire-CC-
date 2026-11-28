"use server";
import { z } from "zod";
import { assertUser } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { friendlyError, type ActionState } from "@/lib/action-state";

/** Opens (or returns) today's job card for an assigned job. */
export async function openMyJobCard(jobId: string): Promise<ActionState> {
  try {
    await assertUser();
    const db = await createClient();
    const { data, error } = await db.rpc("open_job_card", { p_job_id: z.uuid().parse(jobId) });
    if (error) return { error: friendlyError(error) };
    return { ok: true, redirectTo: `/job-cards/${data}` };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}
