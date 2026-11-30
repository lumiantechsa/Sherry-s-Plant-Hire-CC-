import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { ActionButton } from "@/components/app/action-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireUser, ADMIN } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { runAs } from "@/lib/db/engine";
import { setOperatorActive, setTemporaryPassword, setUserActive } from "@/lib/actions/users";
import { OPERATOR_TYPES } from "@/lib/constants";
import { formatDate, relativeTime, todayISO } from "@/lib/format";
import { CreateUserDialog, OperatorDialog, RoleSelect } from "./user-dialogs";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const me = await requireUser(ADMIN);
  const db = await createClient();
  // Accounts without a password (demo people kept only as records) cannot sign in.
  const canSignIn = new Set(
    await runAs({ kind: "service" }, async (tx) => (await tx.query<{ id: string }>("select id from auth.users where encrypted_password is not null")).rows.map((r) => r.id)),
  );
  const [{ data: profiles }, { data: operators }] = await Promise.all([
    db.from("profiles").select("*").order("is_active", { ascending: false }).order("full_name"),
    db.from("operators").select("*, profiles(full_name, email)").order("is_active", { ascending: false }).order("full_name"),
  ]);
  const logins = (profiles ?? []).filter((p) => p.role === "operator" && p.is_active).map((p) => ({ id: p.id, full_name: p.full_name }));
  const soon = todayISO(60);

  return (
    <div>
      <PageHeader title="Users" subtitle="Accounts, roles and the operator / driver register" actions={<CreateUserDialog unlinkedOperators={(operators ?? []).filter((o) => !o.profile_id && o.is_active).map((o) => ({ id: o.id, full_name: o.full_name }))} />} />
      <Card className="mb-5">
        <CardHeader title="User accounts" description="Operators only see their assigned jobs — never finance, settings or users." />
        <Table>
          <THead><tr><TH>Name</TH><TH>Email</TH><TH>Role</TH><TH>Status</TH><TH>Last sign-in</TH><TH /></tr></THead>
          <TBody>
            {(profiles ?? []).map((p) => (
              <TR key={p.id} className={p.is_active ? "" : "opacity-60"}>
                <TD className="font-semibold">{p.full_name}{p.id === me.id && <span className="ml-1 text-xs text-muted">(you)</span>}</TD>
                <TD className="text-muted">{p.email}</TD>
                <TD><RoleSelect userId={p.id} role={p.role} disabled={p.id === me.id} /></TD>
                <TD>{!p.is_active ? <Badge tone="danger">Disabled</Badge> : canSignIn.has(p.id) ? <Badge tone="success">Active</Badge> : <Badge>No login</Badge>}</TD>
                <TD className="text-muted">{p.last_seen_at ? relativeTime(p.last_seen_at) : "Never"}</TD>
                <TD className="text-right">
                  {p.id !== me.id && (
                    <span className="inline-flex gap-1">
                      <ActionButton size="sm" variant="ghost" action={setTemporaryPassword.bind(null, p.id)} confirm={{ title: `Reset password for ${p.full_name}?`, description: "A new temporary password is generated and shown to you once. Their current password stops working.", confirmLabel: "Generate password" }}>Reset password</ActionButton>
                      <ActionButton
                        size="sm"
                        variant={p.is_active ? "danger-outline" : "outline"}
                        action={setUserActive.bind(null, p.id, !p.is_active)}
                        confirm={p.is_active ? { title: `Disable ${p.full_name}?`, description: "They are signed out and can no longer log in. Their history is kept.", confirmLabel: "Disable account" } : undefined}
                      >
                        {p.is_active ? "Disable" : "Enable"}
                      </ActionButton>
                    </span>
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
      <Card>
        <CardHeader title="Operators & drivers" description="People who can be assigned to jobs. Link a login so they can use the mobile job card." action={<OperatorDialog logins={logins} />} />
        <Table>
          <THead><tr><TH>Name</TH><TH>Type</TH><TH>Phone</TH><TH>Licence</TH><TH>Expiry</TH><TH>Login</TH><TH /></tr></THead>
          <TBody>
            {(operators ?? []).map((o) => {
              const linked = Array.isArray(o.profiles) ? o.profiles[0] : o.profiles;
              const expiring = o.licence_expiry && o.licence_expiry < soon;
              return (
                <TR key={o.id} className={o.is_active ? "" : "opacity-60"}>
                  <TD className="font-semibold">{o.full_name}</TD>
                  <TD className="text-muted">{OPERATOR_TYPES[o.operator_type as keyof typeof OPERATOR_TYPES]}</TD>
                  <TD className="text-muted">{o.phone ?? "—"}</TD>
                  <TD className="text-muted">{o.licence_number ?? "—"}</TD>
                  <TD className={expiring ? "font-semibold text-danger" : ""}>{formatDate(o.licence_expiry)}{expiring && " · renew"}</TD>
                  <TD>{linked ? <Badge tone="success">{linked.email}</Badge> : <Badge>No login</Badge>}</TD>
                  <TD className="text-right">
                    <OperatorDialog operator={o} logins={[...logins, ...(linked && o.profile_id ? [{ id: o.profile_id, full_name: linked.full_name }] : [])].filter((l, i, a) => a.findIndex((x) => x.id === l.id) === i)} />
                    <ActionButton size="sm" variant="ghost" action={setOperatorActive.bind(null, o.id, !o.is_active)}>{o.is_active ? "Deactivate" : "Activate"}</ActionButton>
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </Card>
    </div>
  );
}
