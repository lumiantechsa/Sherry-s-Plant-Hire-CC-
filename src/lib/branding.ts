import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/db/server";

export interface Branding {
  companyName: string;
  tagline: string;
  logoUrl: string | null;
  phone: string | null;
}

export function publicLogoUrl(path: string | null | undefined) {
  if (!path) return null;
  return `/api/files/branding/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export const getBranding = cache(async (): Promise<Branding> => {
  const db = await createClient();
  const { data } = await db.rpc("get_branding");
  const row = Array.isArray(data) ? data[0] : data;
  return {
    companyName: row?.company_name ?? "Sherry's Plant Hire CC",
    tagline: row?.tagline ?? "Plant Hire with the Power to Inspire",
    logoUrl: publicLogoUrl(row?.logo_path),
    phone: row?.phone ?? null,
  };
});
