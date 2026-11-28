import type { ZodError } from "zod";
import { z } from "zod";

export type ActionState =
  | {
      ok?: boolean;
      error?: string;
      message?: string;
      fieldErrors?: Record<string, string[] | undefined>;
      redirectTo?: string;
    }
  | undefined;

export function validationError(error: ZodError): ActionState {
  const flat = z.flattenError(error);
  const firstMsg = Object.values(flat.fieldErrors).flat()[0] ?? flat.formErrors[0];
  return {
    ok: false,
    error: firstMsg ? `Please check the form: ${firstMsg}` : "Please check the form.",
    fieldErrors: flat.fieldErrors as Record<string, string[]>,
  };
}

/** Converts database / auth errors to messages that are safe to show users. */
export function friendlyError(err: unknown, fallback = "Something went wrong. Please try again."): string {
  const e = err as { message?: string; code?: string; details?: string } | null;
  const msg = e?.message ?? "";
  if (!msg) return fallback;
  if (e?.code === "23505") return "That record already exists (duplicate value).";
  if (e?.code === "23503") return "This record is linked to other records and cannot be removed.";
  if (e?.code === "42501" || /row-level security/i.test(msg)) {
    return /row-level security/i.test(msg) ? "You do not have permission to do that." : msg;
  }
  if (e?.code === "P0001") return msg; // raised by our business rules
  if (/JWT|session/i.test(msg)) return "Your session has expired. Please sign in again.";
  if (msg.length < 220 && !/syntax|relation|column|function/i.test(msg)) return msg;
  console.error("[action error]", err);
  return fallback;
}
