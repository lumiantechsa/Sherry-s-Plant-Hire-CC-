"use client";
import * as React from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Pencil, Plus } from "lucide-react";
import { saveSite, setSiteActive } from "@/lib/actions/customers";
import { ActionForm, Field, FormMessage, SubmitButton } from "@/components/app/form";
import { ActionButton } from "@/components/app/action-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import type { Database } from "@/types/database";

type Site = Database["public"]["Tables"]["customer_sites"]["Row"];

export function SiteManager({ customerId, sites }: { customerId: string; sites: Site[] }) {
  return (
    <div>
      <ul className="divide-y divide-line">
        {sites.length === 0 && <li className="py-3 text-sm text-muted">No delivery / site addresses yet.</li>}
        {sites.map((s) => (
          <li key={s.id} className={`flex items-start gap-3 py-3 ${s.is_active ? "" : "opacity-50"}`}>
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-dark" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold text-ink">{s.name}{!s.is_active && " (inactive)"}</p>
              {s.address && <p className="text-muted">{s.address}</p>}
              {(s.contact_person || s.contact_phone) && (
                <p className="text-muted">{[s.contact_person, s.contact_phone].filter(Boolean).join(" · ")}</p>
              )}
            </div>
            <SiteDialog customerId={customerId} site={s} />
            <ActionButton variant="ghost" size="sm" action={() => setSiteActive(s.id, customerId, !s.is_active)}>
              {s.is_active ? "Deactivate" : "Activate"}
            </ActionButton>
          </li>
        ))}
      </ul>
      <div className="pt-2">
        <SiteDialog customerId={customerId} />
      </div>
    </div>
  );
}

function SiteDialog({ customerId, site }: { customerId: string; site?: Site }) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const [state, action, actionPending] = useActionState(async (prev: Parameters<typeof saveSite>[0], fd: FormData) => {
    const res = await saveSite(prev, fd);
    if (res?.ok) {
      setOpen(false);
      router.refresh();
    }
    return res;
  }, undefined);
  const fe = state?.fieldErrors ?? {};
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {site ? (
          <Button variant="ghost" size="icon" aria-label={`Edit ${site.name}`}><Pencil /></Button>
        ) : (
          <Button variant="outline" size="sm"><Plus /> Add site</Button>
        )}
      </DialogTrigger>
      <DialogContent title={site ? "Edit site" : "Add site / delivery address"}>
        <ActionForm action={action} pending={actionPending} className="grid gap-4">
          <input type="hidden" name="customer_id" value={customerId} />
          {site && <input type="hidden" name="id" value={site.id} />}
          <Field label="Site name" name="name" error={fe.name} required>
            <Input id="name" name="name" defaultValue={site?.name} required placeholder="e.g. N12 Stormwater Upgrade" />
          </Field>
          <Field label="Address / directions" name="address" error={fe.address}>
            <Textarea id="address" name="address" defaultValue={site?.address ?? ""} rows={2} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Site contact" name="contact_person">
              <Input id="contact_person" name="contact_person" defaultValue={site?.contact_person ?? ""} />
            </Field>
            <Field label="Contact phone" name="contact_phone">
              <Input id="contact_phone" name="contact_phone" type="tel" defaultValue={site?.contact_phone ?? ""} />
            </Field>
          </div>
          <Field label="Notes" name="notes">
            <Textarea id="notes" name="notes" defaultValue={site?.notes ?? ""} rows={2} />
          </Field>
          <FormMessage state={state?.ok ? undefined : state} />
          <div className="flex justify-end"><SubmitButton>{site ? "Save site" : "Add site"}</SubmitButton></div>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
