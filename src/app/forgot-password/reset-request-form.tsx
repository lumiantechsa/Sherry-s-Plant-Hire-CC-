"use client";
import { useActionState } from "react";
import { requestPasswordReset } from "@/lib/actions/auth";
import { ActionForm, Field, FormMessage, SubmitButton } from "@/components/app/form";
import { Input } from "@/components/ui/input";

export function ResetRequestForm() {
  const [state, action, actionPending] = useActionState(requestPasswordReset, undefined);
  return (
    <ActionForm action={action} pending={actionPending} className="flex flex-col gap-4">
      <Field label="Email" name="email">
        <Input id="email" name="email" type="email" autoComplete="email" required className="h-12 text-base" />
      </Field>
      <FormMessage state={state} />
      <SubmitButton size="lg" className="w-full" pendingText="Sending…">
        Send reset link
      </SubmitButton>
    </ActionForm>
  );
}
