import { z } from "zod";

/** Trims; empty → null. */
export const zText = (max = 255) =>
  z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? null : v.trim()) : (v ?? null)),
    z.string().max(max, `Must be ${max} characters or fewer`).nullable(),
  );

export const zRequired = (label: string, max = 255) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    z.string().min(1, `${label} is required`).max(max, `${label} must be ${max} characters or fewer`),
  );

export const zEmail = (label = "Email") =>
  z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? null : v.trim().toLowerCase()) : null),
    z.email(`${label} must be a valid email address`).max(254).nullable(),
  );

function toNumber(v: unknown): unknown {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "number") return v;
  if (typeof v !== "string") return v;
  let s = v.trim().replace(/\s/g, "").replace(/^R/i, "");
  if (s === "") return undefined;
  if (s.includes(",") && !s.includes(".")) s = s.replace(",", ".");
  s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export const zMoney = (label = "Amount") =>
  z.preprocess(
    (v) => toNumber(v) ?? 0,
    z.number({ error: `${label} must be a number` }).min(0, `${label} cannot be negative`).max(100_000_000),
  );

export const zOptNumber = (label = "Value", max = 10_000_000) =>
  z.preprocess(
    (v) => toNumber(v) ?? null,
    z.number({ error: `${label} must be a number` }).min(0, `${label} cannot be negative`).max(max).nullable(),
  );

export const zInt = (label: string, min = 0, max = 100_000) =>
  z.preprocess(
    (v) => toNumber(v) ?? 0,
    z.number({ error: `${label} must be a number` }).int(`${label} must be a whole number`).min(min).max(max),
  );

export const zDate = (label = "Date") =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null),
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${label} must be a valid date`).nullable(),
  );

export const zTime = (label = "Time") =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? v.trim().slice(0, 5) : null),
    z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, `${label} must be a valid time (HH:MM)`).nullable(),
  );

export const zUuid = (label = "Selection") =>
  z.preprocess((v) => (typeof v === "string" ? v.trim() : v), z.uuid(`${label} is required`));

export const zOptUuid = () =>
  z.preprocess((v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null), z.uuid().nullable());

export const zBool = () => z.preprocess((v) => v === "on" || v === "true" || v === true || v === "1", z.boolean());

export function enumOf<T extends readonly [string, ...string[]]>(values: T, label: string) {
  return z.enum(values, { error: `Select a valid ${label.toLowerCase()}` });
}

export function formToObject(formData: FormData) {
  const obj: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string") obj[k] = v;
  return obj;
}
