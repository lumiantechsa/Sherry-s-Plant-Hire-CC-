import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { FileText, Lock, Mail, ShieldAlert, Unlock } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ActionButton } from "@/components/app/action-button";
import { ActivityList, type ActivityLog } from "@/components/app/activity-list";
import { JobCardSummary } from "@/components/app/job-card-summary";
import { JobCardStatusBadge } from "@/components/app/status-badges";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { requireUser, isStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { approveJobCard, emailJobCardCopy, overrideJobCard, relockJobCard, returnJobCard } from "@/lib/actions/job-cards";
import { signedUrls } from "@/lib/storage";
import { first } from "@/lib/utils";
import { JobCardForm } from "./job-card-form";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("job_cards").select("card_number").eq("id", id).maybeSingle();
  return { title: data?.card_number ?? "Job card" };
}

export default async function JobCardPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const supabase = await createClient();
  const { data: card } = await supabase
    .from("job_cards")
    .select("*, operators(full_name), job_card_entries(*), job_card_signatures(*), job_card_photos(*)")
    .eq("id", id)
    .maybeSingle();
  if (!card) notFound();

  const staff = isStaff(user.role);
  const { data: job } = await supabase.from("operator_jobs").select("*").eq("id", card.job_id).maybeSingle();
  const photoUrls = await signedUrls(supabase, "job-cards", card.job_card_photos.map((p) => p.storage_path));
  const formProps = {
    card: { ...card, fuel_litres: card.fuel_litres != null ? Number(card.fuel_litres) : null },
    job: {
      job_number: job?.job_number ?? null,
      customer_name: job?.customer_name ?? null,
      site_name: job?.site_name ?? null,
      site_address: job?.site_address ?? null,
      contact_person: job?.contact_person ?? null,
      contact_phone: job?.contact_phone ?? null,
      description: job?.description ?? null,
      customer_notes: job?.customer_notes ?? null,
      expected_end_date: job?.expected_end_date ?? null,
    },
    entries: [...card.job_card_entries]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((e) => ({ ...e, meter_start: e.meter_start != null ? Number(e.meter_start) : null, meter_finish: e.meter_finish != null ? Number(e.meter_finish) : null, hours: e.hours != null ? Number(e.hours) : null, quantity: e.quantity != null ? Number(e.quantity) : null })),
    signatures: card.job_card_signatures,
    photos: card.job_card_photos.map((p) => ({ id: p.id, category: p.category, caption: p.caption, url: photoUrls.get(p.storage_path) ?? null })),
    operatorName: first(card.operators)?.full_name ?? user.profile.full_name,
    isStaff: staff,
  };

  if (!staff) {
    return (
      <div>
        <Link href="/my-jobs" className="mb-3 inline-flex text-sm font-semibold text-muted">← My jobs</Link>
        <JobCardForm {...formProps} />
      </div>
    );
  }

  const { data: logs } = await supabase
    .from("audit_logs")
    .select("id, occurred_at, actor_name, entity_type, entity_id, entity_label, action, summary, changes")
    .or(`entity_id.eq.${id},metadata->>parent_id.eq.${id}`)
    .order("occurred_at", { ascending: false })
    .limit(40);

  const editingAsStaff = card.status === "open" || !card.locked;
  const isAdmin = user.role === "admin";
  const cardForSummary = { ...card, job_card_photos: card.job_card_photos };

  return (
    <div>
      <PageHeader
        back={{ href: `/jobs/${card.job_id}`, label: job?.job_number ?? "Job" }}
        eyebrow={<JobCardStatusBadge status={card.status} locked={card.locked} />}
        title={card.card_number}
        subtitle={`${job?.customer_name ?? ""} · ${job?.site_name ?? ""}`}
        actions={
          <>
            <Button asChild variant="outline"><a href={`/api/job-cards/${id}/pdf`} target="_blank" rel="noreferrer"><FileText /> PDF</a></Button>
            {card.status !== "open" && <ActionButton variant="outline" action={emailJobCardCopy.bind(null, id)}><Mail /> Email copy to customer</ActionButton>}
            {card.status === "submitted" && (
              <>
                <ActionButton variant="outline" action={returnJobCard.bind(null, id)} confirm={{ title: "Return to operator?", description: "Signatures are cleared so the card can be corrected and re-signed.", confirmLabel: "Return card" }} reason={{ label: "What needs fixing?", required: true }}>Return to operator</ActionButton>
                <ActionButton variant="success" action={approveJobCard.bind(null, id)}>Approve job card</ActionButton>
              </>
            )}
            {isAdmin && card.locked && (
              <ActionButton variant="danger-outline" action={overrideJobCard.bind(null, id)} confirm={{ title: "Manager override", description: "Unlocks the signed hours for editing. The reason and every change are written to the audit log.", confirmLabel: "Unlock card" }} reason={{ label: "Reason for override", required: true }}>
                <ShieldAlert /> Manager override
              </ActionButton>
            )}
            {!card.locked && card.status !== "open" && <ActionButton variant="dark" action={relockJobCard.bind(null, id)}><Lock /> Save &amp; re-lock</ActionButton>}
          </>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          {editingAsStaff ? (
            <>
              {card.status !== "open" && (
                <div className="mb-3 flex items-center gap-2 rounded-md border border-danger/30 bg-danger-50 px-4 py-2 text-sm text-danger"><Unlock className="h-4 w-4" /> Unlocked by manager override — edit below, then “Save &amp; re-lock”.</div>
              )}
              <JobCardForm {...formProps} />
            </>
          ) : (
            <JobCardSummary card={cardForSummary as never} photoUrls={photoUrls} />
          )}
        </div>
        <Card className="h-fit">
          <CardHeader title="Audit trail" description="Every change to hours, rates and signatures." />
          <CardBody className="py-2"><ActivityList logs={(logs ?? []).map((l) => ({ ...l, summary: l.summary })) as ActivityLog[]} /></CardBody>
        </Card>
      </div>
    </div>
  );
}
