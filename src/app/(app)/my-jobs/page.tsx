import Link from "next/link";
import type { Metadata } from "next";
import { CalendarClock, ChevronRight, ClipboardCheck, HardHat, MapPin, Phone } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatTime, todayISO } from "@/lib/format";
import { JOB_STATUS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { OpenCardButton } from "./open-card-button";

export const metadata: Metadata = { title: "My jobs" };

export default async function MyJobsPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const today = todayISO();

  // Staff see every live job here (useful for testing what operators see).
  const jobsQuery = supabase.from("operator_jobs").select("*").in("status", ["scheduled", "active", "completed"]).order("start_date");
  if (user.role === "operator" && !user.operatorId) {
    {
      return (
        <Card><EmptyState icon={HardHat} title="Your login isn't linked to an operator profile yet" description="Ask the office to link your account under Users." /></Card>
      );
    }
  }
  const [{ data: jobs }, { data: equipment }, { data: cards }] = await Promise.all([
    jobsQuery,
    supabase.from("operator_job_equipment").select("*"),
    supabase.from("job_cards").select("id, job_id, card_number, work_date, status, locked, total_hours").order("work_date", { ascending: false }).limit(60),
  ]);

  const list = (jobs ?? []).map((j) => ({
    ...j,
    machines: (equipment ?? []).filter((e) => e.job_id === j.id).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    todayCard: (cards ?? []).find((c) => c.job_id === j.id && c.work_date === today),
    openCards: (cards ?? []).filter((c) => c.job_id === j.id && c.status === "open" && c.work_date !== today),
  }));
  const recent = (cards ?? []).filter((c) => c.status !== "open").slice(0, 6);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm font-semibold text-muted">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Johannesburg" })}</p>
        <h1 className="font-display text-3xl font-bold uppercase tracking-wide text-ink">Hi {user.profile.full_name.split(" ")[0]}</h1>
        <p className="text-sm text-muted">{list.length ? `You have ${list.length} job${list.length === 1 ? "" : "s"} assigned.` : "No jobs assigned right now."}</p>
      </div>

      {list.length === 0 && <Card><EmptyState icon={HardHat} title="No assigned jobs" description="New jobs from the office will appear here." /></Card>}

      {list.map((j) => {
        const startsLater = j.start_date && j.start_date > today;
        return (
          <section key={j.id} className={cn("overflow-hidden rounded-lg border bg-white", j.todayCard?.status === "open" ? "border-brand shadow-md" : "border-line")}>
            <div className="flex items-center justify-between bg-ink px-4 py-2 text-white">
              <span className="font-display text-sm font-bold uppercase tracking-widest text-brand">{j.job_number}</span>
              <span className="text-xs font-semibold uppercase">{JOB_STATUS[j.status as keyof typeof JOB_STATUS]?.label}</span>
            </div>
            <div className="space-y-3 px-4 py-4">
              <div>
                <h2 className="font-display text-2xl font-bold uppercase leading-tight">{j.customer_name}</h2>
                <p className="font-medium text-ink-2">{j.site_name}</p>
              </div>
              <div className="space-y-1.5 text-[15px]">
                {j.machines.map((m) => (
                  <p key={m.id} className="flex items-center gap-2"><HardHat className="h-4 w-4 text-brand-dark" /><span className="font-semibold">{m.equipment_name}</span><span className="text-muted">{m.asset_number}</span></p>
                ))}
                <p className="flex items-center gap-2"><CalendarClock className="h-4 w-4 text-brand-dark" />{formatDate(j.start_date)} at {formatTime(j.start_time)}{j.expected_end_date && <span className="text-muted">→ {formatDate(j.expected_end_date)}</span>}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {j.site_address && (
                  <a href={`https://maps.google.com/?q=${encodeURIComponent(j.site_address)}`} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-1.5 rounded-md border border-line-strong px-3 text-sm font-semibold"><MapPin className="h-4 w-4" /> Directions</a>
                )}
                {j.contact_phone && (
                  <a href={`tel:${j.contact_phone}`} className="inline-flex h-11 items-center gap-1.5 rounded-md border border-line-strong px-3 text-sm font-semibold"><Phone className="h-4 w-4" /> {j.contact_person ?? "Call site"}</a>
                )}
              </div>
              {j.customer_notes && <p className="rounded-md bg-brand-50 px-3 py-2 text-sm">{j.customer_notes}</p>}
              {j.openCards.map((c) => (
                <Link key={c.id} href={`/job-cards/${c.id}`} className="flex items-center justify-between rounded-md border border-danger/40 bg-danger-50 px-3 py-2.5 text-sm font-semibold text-danger">
                  Unsubmitted job card {formatDate(c.work_date)} <ChevronRight className="h-4 w-4" />
                </Link>
              ))}
              {j.todayCard ? (
                j.todayCard.status === "open" ? (
                  <Link href={`/job-cards/${j.todayCard.id}`} className="flex h-16 w-full items-center justify-center gap-2 rounded-md bg-brand text-lg font-bold text-ink">
                    <ClipboardCheck className="h-5 w-5" /> Continue today&apos;s job card
                  </Link>
                ) : (
                  <Link href={`/job-cards/${j.todayCard.id}`} className="flex h-14 w-full items-center justify-center gap-2 rounded-md bg-success-50 font-semibold text-success">
                    <ClipboardCheck className="h-5 w-5" /> Today&apos;s card submitted ({j.todayCard.total_hours ?? "—"} hrs)
                  </Link>
                )
              ) : startsLater ? (
                <p className="rounded-md bg-canvas px-3 py-3 text-center text-sm font-medium text-muted">Starts {formatDate(j.start_date)} — job card opens on the day</p>
              ) : (
                <OpenCardButton jobId={j.id} label="Start today's job card" />
              )}
            </div>
          </section>
        );
      })}

      {recent.length > 0 && (
        <section>
          <h2 className="mb-2 font-display text-lg font-bold uppercase tracking-wide">Recent job cards</h2>
          <Card>
            <ul className="divide-y divide-line">
              {recent.map((c) => (
                <li key={c.id}>
                  <Link href={`/job-cards/${c.id}`} className="flex items-center justify-between px-4 py-3">
                    <span><span className="font-semibold">{c.card_number}</span> <span className="text-muted">· {formatDate(c.work_date)}</span></span>
                    <span className="text-sm font-semibold text-muted">{c.status === "approved" ? "Approved" : "Submitted"} · {c.total_hours ?? "—"} hrs</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  );
}
