import "server-only";
import type { SupabaseServer } from "@/lib/supabase/server";

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];
export const DOC_TYPES = [...IMAGE_TYPES, "application/pdf"];

export function extFor(mime: string) {
  return ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "application/pdf": "pdf" } as Record<string, string>)[mime] ?? "bin";
}

/** Signed URLs (1 hour) for private files; respects storage RLS of the caller. */
export async function signedUrls(supabase: SupabaseServer, bucket: string, paths: string[]) {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return new Map<string, string>();
  const { data } = await supabase.storage.from(bucket).createSignedUrls(unique, 3600);
  return new Map<string, string>((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]));
}

export function validateUpload(file: unknown, allowed: string[], maxBytes: number): string | null {
  if (!(file instanceof File) || file.size === 0) return "Choose a file to upload.";
  if (!allowed.includes(file.type)) return "That file type is not allowed.";
  if (file.size > maxBytes) return `File is too large (max ${Math.round(maxBytes / 1048576)} MB).`;
  return null;
}
