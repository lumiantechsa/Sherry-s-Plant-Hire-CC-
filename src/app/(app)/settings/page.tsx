import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { requireUser, ADMIN } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { publicLogoUrl } from "@/lib/branding";
import { aiConfigured } from "@/lib/ai/openai";
import { formatDateTime } from "@/lib/format";
import { SettingsForms } from "./settings-forms";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireUser(ADMIN);
  const supabase = await createClient();
  const { data: s } = await supabase.from("company_settings").select("*").eq("id", 1).single();
  if (!s) throw new Error("Company settings missing");
  return (
    <div>
      <PageHeader title="Settings" subtitle={`Last updated ${formatDateTime(s.updated_at)}`} />
      <SettingsForms s={s} logoUrl={publicLogoUrl(s.logo_path)} aiConfigured={aiConfigured()} emailConfigured={Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM_ADDRESS)} />
    </div>
  );
}
