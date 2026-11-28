import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getBranding } from "@/lib/branding";
import { getCurrentUser, homeFor } from "@/lib/auth";
import { AuthShell } from "./auth-shell";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user.role));
  const [{ next }, branding] = await Promise.all([searchParams, getBranding()]);
  return (
    <AuthShell branding={branding}>
      <h1 className="font-display text-3xl font-bold uppercase tracking-wide text-ink">Sign in</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Operations system for {branding.companyName}</p>
      <LoginForm next={next} />
    </AuthShell>
  );
}
