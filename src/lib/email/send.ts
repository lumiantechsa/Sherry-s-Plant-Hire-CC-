import "server-only";
import { Resend } from "resend";
import type { SupabaseServer } from "@/lib/supabase/server";
import { htmlToText, type EmailBrand } from "./templates";
import { publicLogoUrl } from "@/lib/branding";

export type EmailType = "job_confirmation" | "job_card_copy" | "invoice" | "invoice_reminder";

export interface Attachment {
  filename: string;
  content: Buffer;
}

export interface EmailProvider {
  name: string;
  send(msg: { from: string; to: string[]; replyTo?: string; subject: string; html: string; text: string; attachments?: Attachment[] }): Promise<{ id: string | null }>;
}

class ResendProvider implements EmailProvider {
  name = "resend";
  private client = new Resend(process.env.RESEND_API_KEY);
  async send(msg: Parameters<EmailProvider["send"]>[0]) {
    const { data, error } = await this.client.emails.send({
      from: msg.from,
      to: msg.to,
      replyTo: msg.replyTo,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      attachments: msg.attachments?.map((a) => ({ filename: a.filename, content: a.content })),
    });
    if (error) throw new Error(error.message);
    return { id: data?.id ?? null };
  }
}

/** Returns the configured provider, or null when email is not set up. */
function provider(): EmailProvider | null {
  if (process.env.RESEND_API_KEY) return new ResendProvider();
  return null;
}

export async function loadEmailBrand(supabase: SupabaseServer): Promise<EmailBrand & { fromName: string; replyTo: string | null }> {
  const { data: s } = await supabase.from("company_settings").select("*").eq("id", 1).single();
  return {
    companyName: s?.company_name ?? "Sherry's Plant Hire CC",
    tagline: s?.tagline ?? "",
    phone: s?.phone ?? null,
    email: s?.email ?? null,
    address: s?.address ?? null,
    logoUrl: publicLogoUrl(s?.logo_path),
    fromName: s?.email_from_name ?? "Sherry's Plant Hire",
    replyTo: s?.email_reply_to ?? s?.email ?? null,
  };
}

/**
 * Sends a transactional email and records the outcome in email_logs.
 * Without RESEND_API_KEY, development records a "simulated" send and
 * production records a failure — nothing is silently dropped.
 */
export async function sendLoggedEmail(
  supabase: SupabaseServer,
  userId: string,
  msg: {
    type: EmailType;
    to: string;
    subject: string;
    html: string;
    fromName: string;
    replyTo: string | null;
    entityType: string;
    entityId: string;
    attachments?: Attachment[];
  },
): Promise<{ ok: boolean; status: "sent" | "failed" | "simulated"; error?: string }> {
  const p = provider();
  const fromAddress = process.env.EMAIL_FROM_ADDRESS;
  let status: "sent" | "failed" | "simulated";
  let error: string | undefined;
  let providerId: string | null = null;

  if (!p || !fromAddress) {
    if (process.env.NODE_ENV !== "production") {
      status = "simulated";
      console.info(`[email:simulated] ${msg.type} → ${msg.to}: ${msg.subject}`);
    } else {
      status = "failed";
      error = "Email is not configured (RESEND_API_KEY / EMAIL_FROM_ADDRESS).";
    }
  } else {
    try {
      const res = await p.send({
        from: `${msg.fromName.replace(/[<>"]/g, "")} <${fromAddress}>`,
        to: [msg.to],
        replyTo: msg.replyTo ?? undefined,
        subject: msg.subject,
        html: msg.html,
        text: htmlToText(msg.html),
        attachments: msg.attachments,
      });
      providerId = res.id;
      status = "sent";
    } catch (e) {
      status = "failed";
      error = e instanceof Error ? e.message.slice(0, 300) : "Unknown error";
    }
  }

  await supabase.from("email_logs").insert({
    email_type: msg.type,
    recipient: msg.to,
    subject: msg.subject.slice(0, 300),
    entity_type: msg.entityType,
    entity_id: msg.entityId,
    status,
    provider: p?.name ?? "none",
    provider_message_id: providerId,
    error: error ?? null,
    sent_by: userId,
  });
  return { ok: status !== "failed", status, error };
}
