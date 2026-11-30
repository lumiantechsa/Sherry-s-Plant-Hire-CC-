"use client";
import { useActionState } from "react";
import Link from "next/link";
import { signIn } from "@/lib/actions/auth";
import { ActionForm, Field, FormMessage, SubmitButton } from "@/components/app/form";
import { Input } from "@/components/ui/input";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, actionPending] = useActionState(signIn, undefined);
  return (
    <ActionForm action={action} pending={actionPending} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="Username or email" name="email">
        <Input id="email" name="email" type="text" autoComplete="username" autoCapitalize="none" required className="h-12 text-base" />
      </Field>
      <Field label="Password" name="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-12 text-base" />
      </Field>
      <FormMessage state={state} />
      <SubmitButton size="lg" className="w-full" pendingText="Signing in…">
        Sign in
      </SubmitButton>
      <Link href="/forgot-password" className="text-center text-sm font-medium text-muted hover:text-ink">
        Forgot your password?
      </Link>
    </ActionForm>
  );
}
