#!/usr/bin/env node
/**
 * Creates the first Management/Admin account on a fresh (production) project.
 *
 *   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *   node scripts/create-admin.mjs ahmed@example.co.za "Ahmed"
 *
 * A strong temporary password is generated and printed once (or set ADMIN_PASSWORD).
 */
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const [email, fullName = "Management"] = process.argv.slice(2);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!email || !url || !key) {
  console.error('Usage: NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/create-admin.mjs <email> "<full name>"');
  process.exit(1);
}
const password = process.env.ADMIN_PASSWORD || randomBytes(12).toString("base64url");
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  app_metadata: { role: "admin" },
  user_metadata: { full_name: fullName },
});
if (error) {
  console.error("Failed:", error.message);
  process.exit(1);
}
const { error: pErr } = await admin.from("profiles").update({ role: "admin", full_name: fullName }).eq("id", data.user.id);
if (pErr) console.warn("Profile update warning:", pErr.message);
console.log(`Admin created: ${email}`);
if (!process.env.ADMIN_PASSWORD) console.log(`Temporary password (shown once): ${password}\nChange it after first sign-in (profile menu → Change password).`);
