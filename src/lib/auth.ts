import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export type Role = Database["public"]["Enums"]["app_role"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export interface CurrentUser {
  id: string;
  email: string;
  role: Role;
  profile: Profile;
  operatorId: string | null;
}

export const STAFF: Role[] = ["admin", "office"];
export const ADMIN: Role[] = ["admin"];

/** Resolves the signed-in, active user (once per request). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!profile || !profile.is_active) return null;

  let operatorId: string | null = null;
  if (profile.role === "operator") {
    const { data: op } = await supabase.from("operators").select("id").eq("profile_id", user.id).maybeSingle();
    operatorId = op?.id ?? null;
  }
  return { id: user.id, email: user.email ?? profile.email, role: profile.role, profile, operatorId };
});

export function homeFor(role: Role) {
  return role === "operator" ? "/my-jobs" : "/dashboard";
}

/** Use in pages/layouts. Redirects when signed out or not permitted. */
export async function requireUser(roles?: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (roles && !roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}

export class PermissionError extends Error {
  constructor(message = "You do not have permission to do that.") {
    super(message);
  }
}

/** Use in server actions / route handlers. Throws instead of redirecting. */
export async function assertUser(roles?: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new PermissionError("Your session has expired. Please sign in again.");
  if (roles && !roles.includes(user.role)) throw new PermissionError();
  return user;
}

export const isStaff = (role: Role) => role === "admin" || role === "office";
