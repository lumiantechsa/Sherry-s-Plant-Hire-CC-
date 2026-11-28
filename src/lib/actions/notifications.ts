"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionState } from "@/lib/action-state";

export async function markNotificationsRead(ids?: string[]): Promise<ActionState> {
  try {
    const user = await assertUser();
    const supabase = await createClient();
    let q = supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("recipient_id", user.id).is("read_at", null);
    if (ids?.length) q = q.in("id", z.array(z.uuid()).max(500).parse(ids));
    const { error } = await q;
    if (error) return { error: friendlyError(error) };
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

/** Marks one notification read and returns where to go. */
export async function openNotification(id: string): Promise<ActionState> {
  try {
    const user = await assertUser();
    const supabase = await createClient();
    const { data } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", z.uuid().parse(id))
      .eq("recipient_id", user.id)
      .select("link")
      .maybeSingle();
    const link = data?.link && data.link.startsWith("/") && !data.link.startsWith("//") ? data.link : "/notifications";
    return { ok: true, redirectTo: link };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}
