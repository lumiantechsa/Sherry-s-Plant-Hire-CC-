import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { JobCardSummary } from "@/components/app/job-card-summary";
import { JobStatusBadge } from "@/components/app/status-badges";
import { ActionButton } from "@/components/app/action-button";
import { Alert } from "@/components/app/form";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadJobBilling } from "@/lib/billing/load";
import { checkJobForInvoicing } from "@/lib/billing/checks";
import { approveJobCard, returnJobCard } from "@/lib/actions/job-cards";
import { signedUrls } from "@/lib/storage";
import { aiConfigured } from "@/lib/ai/openai";
import { formatDate } from "@/lib/format";
import { InvoiceBuilder } from "./invoice-builder";

export const metadata: Metadata = { title: "Review & create invoice" };

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(STAFF);
  const { id } = await params;
  const supabase = await createClient();
  const data = await loadJobBilling(supabase, id);
  if (!data) notFound();
  const { job, customer, cardRows } = data;

  const { data: live } = await supabase.from("invoices").select("id").eq("job_id", id).neq("status", "cancelled").maybeSingle();
  if (live) redirect(`/invoices/${live.id}`);

  const { data: settings } = await supabase.from("company_settings").select("ai_enabled").eq("id", 1).single();
  const issues = checkJobForInvoicing({ job: data.billingJob, equipment: data.equipment, cards: data.cards, defaults: data.defaults });
  const photoUrls = await signedUrls(supabase, "job-cards", cardRows.flatMap((c) => (c.job_card_photos ?? []).map((p) => p.storage_path)));
  const notReady = !["completed", "awaiting_approval", "ready_to_invoice"].includes(job.status);

  return (
    <div>
      <PageHeader
        back={{ href: `/jobs/${id}`, label: job.job_number ?? "Job" }}
        eyebrow={<JobStatusBadge status={job.status} />}
        title="Review & create invoice"
        subtitle={<>{job.job_number} · <span className="font-semibold text-ink">{customer?.name}</span>{job.site_name && ` · ${job.site_name}`}{job.purchase_order_number && ` · PO ${job.purchase_order_number}`}</>}
      />
      {notReady && (
        <Alert tone="info" className="mb-4" title="This job is still in progress">
          Invoicing opens once the final job card is submitted or the job is marked complete. You can preview the charges below.
        </Alert>
      )}
      <div className="grid gap-5 xl:grid-cols-[1fr_440px]">
        <div className="flex min-w-0 flex-col gap-4">
          <p className="text-sm text-muted">
            {cardRows.length} job card{cardRows.length === 1 ? "" : "s"}
            {cardRows.length > 0 && ` · ${formatDate(cardRows[0].work_date)} – ${formatDate(cardRows[cardRows.length - 1].work_date)}`}
          </p>
          {cardRows.map((card) => (
            <JobCardSummary
              key={card.id}
              card={card}
              photoUrls={photoUrls}
              issues={issues}
              actions={
                card.status === "submitted" ? (
                  <>
                    <ActionButton size="sm" variant="outline" action={returnJobCard.bind(null, card.id)} confirm={{ title: `Return ${card.card_number} to operator?`, description: "Signatures are cleared so the operator can correct the card and get it re-signed.", confirmLabel: "Return card" }} reason={{ label: "What needs fixing?", required: true }}>
                      Return
                    </ActionButton>
                    <ActionButton size="sm" variant="success" action={approveJobCard.bind(null, card.id)}>Approve</ActionButton>
                  </>
                ) : card.status === "open" ? (
                  <Link href={`/job-cards/${card.id}`} className="text-sm font-semibold text-warning hover:underline">Still open →</Link>
                ) : null
              }
            />
          ))}
          {cardRows.length === 0 && <Alert tone="warning" title="No job cards yet">Open a job card from the job page to capture hours.</Alert>}
        </div>
        <InvoiceBuilder
          jobId={id}
          job={data.billingJob}
          equipment={data.equipment}
          cards={data.cards}
          defaults={data.defaults}
          aiEnabled={Boolean(settings?.ai_enabled) && aiConfigured()}
        />
      </div>
    </div>
  );
}
