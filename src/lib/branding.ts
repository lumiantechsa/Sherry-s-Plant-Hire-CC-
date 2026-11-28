import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";

export interface Branding {
  companyName: string;
  tagline: string;
  logoUrl: string | null;
  phone: string | null;
}

export function publicLogoUrl(path: string | null | undefined) {
  if (!path) return null;
  return `${publicEnv.supabaseUrl()}/storage/v1/object/public/branding/${path}`;
}

export const getBranding = cache(async (): Promise<Branding> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_branding");
  const row = Array.isArray(data) ? data[0] : data;
  return {
    companyName: row?.company_name ?? "Sherry's Plant Hire CC",
    tagline: row?.tagline ?? "Plant Hire with the Power to Inspire",
    logoUrl: publicLogoUrl(row?.logo_path),
    phone: row?.phone ?? null,
  };
});
