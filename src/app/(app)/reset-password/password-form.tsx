"use client";
import { useActionState } from "react";
import { updatePassword } from "@/lib/actions/auth";
import { ActionForm, Field, FormMessage, SubmitButton } from "@/components/app/form";
import { Input } from "@/components/ui/input";

export function PasswordForm() {
  const [state, action, actionPending] = useActionState(updatePassword, undefined);
  return (
    <ActionForm action={action} pending={actionPending} className="flex flex-col gap-4">
      <Field label="New password" name="password">
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <Field label="Confirm password" name="confirm">
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <FormMessage state={state} />
      <SubmitButton>Update password</SubmitButton>
    </ActionForm>
  );
}
