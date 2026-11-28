import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Escape a value for safe use inside a PostgREST `or()` / `ilike` filter. */
export function escapeFilterValue(value: string) {
  return value.replace(/[%_\\]/g, (m) => `\\${m}`).replace(/[,()"]/g, " ").trim();
}

export function first<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}
