import type { Metadata } from "next";
import Link from "next/link";
import { getBranding } from "@/lib/branding";
import { AuthShell } from "../login/auth-shell";
import { ResetRequestForm } from "./reset-request-form";

export const metadata: Metadata = { title: "Reset password" };

export default async function ForgotPasswordPage() {
  const branding = await getBranding();
  return (
    <AuthShell branding={branding}>
      <h1 className="font-display text-3xl font-bold uppercase tracking-wide text-ink">Reset password</h1>
      <p className="mb-6 mt-1 text-sm text-muted">We&apos;ll email you a secure link to choose a new password.</p>
      <ResetRequestForm />
      <Link href="/login" className="mt-4 block text-center text-sm font-medium text-muted hover:text-ink">
        Back to sign in
      </Link>
    </AuthShell>
  );
}
