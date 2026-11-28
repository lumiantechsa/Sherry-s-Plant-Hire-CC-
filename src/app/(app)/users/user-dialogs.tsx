"use client";
import * as React from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, UserPlus } from "lucide-react";
import { createUser, saveOperator, updateUserRole } from "@/lib/actions/users";
import { ActionForm, Field, FormMessage, SubmitButton } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { OPERATOR_TYPES, ROLE_LABEL } from "@/lib/constants";
import type { ActionState } from "@/lib/action-state";

function useDialog(fn: (p: ActionState, f: FormData) => Promise<ActionState>) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const [state, action, actionPending] = useActionState(async (p: ActionState, f: FormData) => {
    const r = await fn(p, f);
    if (r?.ok) router.refresh();
    return r;
  }, undefined);
  return { open, setOpen, state, action, actionPending };
}

export function CreateUserDialog({ unlinkedOperators }: { unlinkedOperators: { id: string; full_name: string }[] }) {
  const { open, setOpen, state, action, actionPending } = useDialog(createUser);
  const [method, setMethod] = React.useState("password");
  const [role, setRole] = React.useState("operator");
  const fe = state?.fieldErrors ?? {};
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><UserPlus /> Add user</Button></DialogTrigger>
      <DialogContent title="Add user" description="Only management can create accounts. There is no public sign-up.">
        {state?.ok ? (
          <div className="grid gap-4"><FormMessage state={state} /><Button onClick={() => setOpen(false)}>Done</Button></div>
        ) : (
          <ActionForm action={action} pending={actionPending} className="grid gap-4">
            <Field label="Full name" name="full_name" error={fe.full_name} required><Input id="full_name" name="full_name" required /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Email" name="email" error={fe.email} required><Input id="email" name="email" type="email" required /></Field>
              <Field label="Phone" name="phone"><Input id="phone" name="phone" type="tel" /></Field>
            </div>
            <Field label="Role" name="role">
              <Select id="role" name="role" value={role} onChange={(e) => setRole(e.target.value)}>
                {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            {role === "operator" && (
              <Field label="Operator / driver record" name="operator_link" hint="Links the login so they receive their assigned jobs.">
                <Select id="operator_link" name="operator_link" defaultValue={unlinkedOperators[0]?.id ?? "new"}>
                  {unlinkedOperators.map((o) => <option key={o.id} value={o.id}>Link to existing: {o.full_name}</option>)}
                  <option value="new">Create a new operator record</option>
                  <option value="none">Don&apos;t link (no jobs)</option>
                </Select>
              </Field>
            )}
            <Field label="How should they sign in?" name="method">
              <Select id="method" name="method" value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="password">Set a temporary password now</option>
                <option value="invite">Email an invitation link</option>
              </Select>
            </Field>
            {method === "password" && (
              <Field label="Temporary password" name="password" hint="At least 10 characters. They can change it under their profile.">
                <Input id="password" name="password" type="text" minLength={10} autoComplete="off" required />
              </Field>
            )}
            <FormMessage state={state} />
            <div className="flex justify-end"><SubmitButton>Create account</SubmitButton></div>
          </ActionForm>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function RoleSelect({ userId, role, disabled }: { userId: string; role: string; disabled?: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  return (
    <div>
      <Select
        value={role}
        disabled={disabled || pending}
        className="h-8 w-48 text-xs"
        aria-label="Role"
        onChange={(e) => start(async () => { const r = await updateUserRole(userId, e.target.value); if (r?.error) setError(r.error); else { setError(null); router.refresh(); } })}
      >
        {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Select>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

interface Operator { id: string; full_name: string; phone: string | null; email: string | null; operator_type: string; licence_number: string | null; licence_expiry: string | null; profile_id: string | null; notes: string | null }

export function OperatorDialog({ operator, logins }: { operator?: Operator; logins: { id: string; full_name: string }[] }) {
  const { open, setOpen, state, action, actionPending } = useDialog(saveOperator);
  React.useEffect(() => { if (state?.ok) setOpen(false); }, [state, setOpen]);
  const fe = state?.fieldErrors ?? {};
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {operator ? <Button variant="ghost" size="icon" aria-label={`Edit ${operator.full_name}`}><Pencil /></Button> : <Button variant="outline"><UserPlus /> Add operator / driver</Button>}
      </DialogTrigger>
      <DialogContent title={operator ? "Edit operator" : "Add operator / driver"}>
        <ActionForm action={action} pending={actionPending} className="grid gap-4">
          {operator && <input type="hidden" name="id" value={operator.id} />}
          <Field label="Full name" name="full_name" error={fe.full_name} required><Input id="full_name" name="full_name" defaultValue={operator?.full_name} required /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone" name="phone"><Input id="phone" name="phone" defaultValue={operator?.phone ?? ""} /></Field>
            <Field label="Email" name="email" error={fe.email}><Input id="email" name="email" type="email" defaultValue={operator?.email ?? ""} /></Field>
            <Field label="Type" name="operator_type">
              <Select id="operator_type" name="operator_type" defaultValue={operator?.operator_type ?? "operator"}>
                {Object.entries(OPERATOR_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="Linked login" name="profile_id" hint="Lets them see jobs on their phone.">
              <Select id="profile_id" name="profile_id" defaultValue={operator?.profile_id ?? ""}>
                <option value="">— No login —</option>
                {logins.map((l) => <option key={l.id} value={l.id}>{l.full_name}</option>)}
              </Select>
            </Field>
            <Field label="Licence / ticket no." name="licence_number"><Input id="licence_number" name="licence_number" defaultValue={operator?.licence_number ?? ""} /></Field>
            <Field label="Licence expiry" name="licence_expiry" error={fe.licence_expiry}><Input id="licence_expiry" name="licence_expiry" type="date" defaultValue={operator?.licence_expiry ?? ""} /></Field>
          </div>
          <Field label="Notes" name="notes"><Textarea id="notes" name="notes" defaultValue={operator?.notes ?? ""} rows={2} /></Field>
          <FormMessage state={state?.ok ? undefined : state} />
          <div className="flex justify-end"><SubmitButton>Save</SubmitButton></div>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
