"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertUser, ADMIN, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { createAdminClient } from "@/lib/db/admin";
import { friendlyError, validationError, type ActionState } from "@/lib/action-state";
import { randomBytes } from "node:crypto";
import { formToObject, zDate, zEmail, zOptUuid, zRequired, zText } from "@/lib/validation";

const roleEnum = z.enum(["admin", "office", "operator"]);

const createSchema = z.object({
  full_name: zRequired("Full name", 120),
  email: z.preprocess((v) => (typeof v === "string" ? v.trim().toLowerCase() : v), z.email("Enter a valid email")),
  phone: zText(40),
  role: roleEnum,
  password: z.string().max(200).optional(),
  operator_link: z.string().max(40).default("new"),
});

export async function createUser(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertUser(ADMIN);
    const parsed = createSchema.safeParse(formToObject(formData));
    if (!parsed.success) return validationError(parsed.error);
    const v = parsed.data;
    if (!v.password || v.password.length < 10) return { error: "Temporary password must be at least 10 characters." };
    const admin = createAdminClient();
    const res = await admin.auth.admin.createUser({ email: v.email, password: v.password, email_confirm: true, user_metadata: { full_name: v.full_name, phone: v.phone }, app_metadata: { role: v.role } });
    if (res.error || !res.data.user) return { error: res.error?.message.includes("already") ? "A user with that email already exists." : (res.error?.message ?? "Could not create user") };
    const userId = res.data.user.id;

    const db = await createClient();
    // Profile row is created by the database trigger; make sure the details are right.
    await db.from("profiles").update({ role: v.role, full_name: v.full_name, phone: v.phone }).eq("id", userId);
    if (v.role === "operator" && v.operator_link !== "none") {
      if (v.operator_link !== "new" && z.uuid().safeParse(v.operator_link).success) {
        await db.from("operators").update({ profile_id: userId, email: v.email }).eq("id", v.operator_link).is("profile_id", null);
      } else {
        await db.from("operators").insert({ profile_id: userId, full_name: v.full_name, phone: v.phone, email: v.email });
      }
    }
    revalidatePath("/users");
    return { ok: true, message: `Account created for ${v.full_name}. Share the temporary password with them securely.` };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function updateUserRole(userId: string, role: string): Promise<ActionState> {
  try {
    const me = await assertUser(ADMIN);
    const id = z.uuid().parse(userId);
    const r = roleEnum.parse(role);
    if (id === me.id && r !== "admin") return { error: "You cannot remove your own admin access." };
    const db = await createClient();
    const { error } = await db.from("profiles").update({ role: r }).eq("id", id);
    if (error) return { error: friendlyError(error) };
    await createAdminClient().auth.admin.updateUserById(id, { app_metadata: { role: r } });
    revalidatePath("/users");
    return { ok: true, message: "Role updated" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function setUserActive(userId: string, active: boolean): Promise<ActionState> {
  try {
    const me = await assertUser(ADMIN);
    const id = z.uuid().parse(userId);
    if (id === me.id) return { error: "You cannot disable your own account." };
    const db = await createClient();
    const { error } = await db.from("profiles").update({ is_active: active }).eq("id", id);
    if (error) return { error: friendlyError(error) };
    // Ban at the auth layer too, so existing sessions cannot refresh.
    await createAdminClient().auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
    revalidatePath("/users");
    return { ok: true, message: active ? "Account enabled" : "Account disabled" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

/** Sets a new random temporary password and shows it once to the admin. */
export async function setTemporaryPassword(userId: string): Promise<ActionState> {
  try {
    const me = await assertUser(ADMIN);
    const id = z.uuid().parse(userId);
    if (id === me.id) return { error: "Use “Change password” in your profile menu for your own account." };
    const db = await createClient();
    const { data: p } = await db.from("profiles").select("full_name").eq("id", id).single();
    if (!p) return { error: "User not found" };
    const password = `Sph-${randomBytes(6).toString("base64url")}-${randomBytes(3).toString("hex")}`;
    const { error } = await createAdminClient().auth.admin.updateUserById(id, { password });
    if (error) return { error: friendlyError(error) };
    await db.rpc("log_activity", { p_entity_type: "user", p_entity_id: id, p_entity_label: p.full_name, p_action: "password_reset", p_summary: `Temporary password set for ${p.full_name}`, p_sensitive: true });
    return { ok: true, message: `Temporary password for ${p.full_name}: ${password} — shown once, share it securely.` };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

const operatorSchema = z.object({
  id: zOptUuid(),
  full_name: zRequired("Name", 120),
  phone: zText(40),
  email: zEmail(),
  operator_type: z.enum(["operator", "driver", "operator_driver"]),
  licence_number: zText(60),
  licence_expiry: zDate("Licence expiry"),
  profile_id: zOptUuid(),
  notes: zText(1000),
});

export async function saveOperator(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const parsed = operatorSchema.safeParse(formToObject(formData));
    if (!parsed.success) return validationError(parsed.error);
    const { id, ...v } = parsed.data;
    const db = await createClient();
    const { error } = id ? await db.from("operators").update(v).eq("id", id) : await db.from("operators").insert(v);
    if (error) return { error: error.code === "23505" ? "That login is already linked to another operator." : friendlyError(error) };
    revalidatePath("/users");
    return { ok: true, message: "Operator saved" };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export async function setOperatorActive(id: string, active: boolean): Promise<ActionState> {
  try {
    await assertUser(STAFF);
    const db = await createClient();
    const { error } = await db.from("operators").update({ is_active: active }).eq("id", z.uuid().parse(id));
    if (error) return { error: friendlyError(error) };
    revalidatePath("/users");
    return { ok: true };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}
