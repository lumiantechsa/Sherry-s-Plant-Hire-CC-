import Link from "next/link";
import {
  Briefcase, CheckCircle2, ClipboardCheck, FileText, PenLine, RotateCcw, ShieldAlert, Truck, Building2, Banknote, Send, Ban, Settings, Activity,
} from "lucide-react";
import { formatDateTime, relativeTime } from "@/lib/format";

export interface ActivityLog {
  id: string;
  occurred_at: string;
  actor_name: string | null;
  entity_type: string;
  entity_id: string | null;
  entity_label: string | null;
  action: string;
  summary: string;
  changes?: unknown;
}

const ENTITY_HREF: Record<string, (id: string) => string> = {
  job: (id) => `/jobs/${id}`,
  job_card: (id) => `/job-cards/${id}`,
  invoice: (id) => `/invoices/${id}`,
  equipment: (id) => `/equipment/${id}`,
  customer: (id) => `/customers/${id}`,
};

/** Turns raw audit rows into plain-English operational activity. */
export function describe(log: ActivityLog): { text: string; icon: typeof Activity; tone: string } | null {
  const label = log.entity_label ?? "";
  const changes = (log.changes ?? {}) as Record<string, { from: unknown; to: unknown }>;
  const to = changes.status?.to as string | undefined;
  const from = changes.status?.from as string | undefined;
  switch (log.entity_type) {
    case "job":
      if (log.action === "created") return { text: `Job ${label} created`, icon: Briefcase, tone: "text-info" };
      if (to === "scheduled") return { text: `Job ${label} confirmed & scheduled`, icon: Briefcase, tone: "text-info" };
      if (to === "active") return { text: `Job ${label} started — equipment on site`, icon: Truck, tone: "text-brand-dark" };
      if (to === "awaiting_approval") return { text: `Job ${label} completed — awaiting approval`, icon: CheckCircle2, tone: "text-warning" };
      if (to === "ready_to_invoice") return { text: `Job ${label} approved — ready to invoice`, icon: CheckCircle2, tone: "text-success" };
      if (to === "invoiced") return { text: `Job ${label} invoiced`, icon: FileText, tone: "text-success" };
      if (to === "cancelled") return { text: `Job ${label} cancelled`, icon: Ban, tone: "text-danger" };
      break;
    case "job_card":
      if (log.action === "created") return { text: `Job card ${label} opened`, icon: ClipboardCheck, tone: "text-ink-3" };
      if (to === "submitted") return { text: `Job card ${label} completed & submitted`, icon: ClipboardCheck, tone: "text-warning" };
      if (to === "approved" || log.action === "approved") return { text: `Job card ${label} approved`, icon: CheckCircle2, tone: "text-success" };
      if (log.action === "returned") return { text: log.summary, icon: RotateCcw, tone: "text-warning" };
      if (log.action === "override") return { text: log.summary, icon: ShieldAlert, tone: "text-danger" };
      if (log.action === "hours_changed") return { text: `Hours changed on job card ${label}`, icon: PenLine, tone: "text-warning" };
      break;
    case "job_card_signature":
      if (log.action === "created") return { text: `Signed by ${label}`, icon: PenLine, tone: "text-success" };
      break;
    case "invoice":
      if (log.action === "generated") return { text: log.summary, icon: FileText, tone: "text-info" };
      if (log.action === "approved") return { text: log.summary, icon: CheckCircle2, tone: "text-success" };
      if (to === "approved" || to === "paid" || to === "partially_paid") return null; // covered by explicit approval / payment entries
      if (log.action === "sent" || to === "sent") return { text: `Invoice ${label} sent`, icon: Send, tone: "text-brand-dark" };
      if (log.action === "payment_recorded") return { text: log.summary, icon: Banknote, tone: "text-success" };
      if (log.action === "cancelled") return { text: log.summary, icon: Ban, tone: "text-danger" };
      if (to === "awaiting_approval") return { text: `Invoice for ${label} submitted for approval`, icon: FileText, tone: "text-warning" };
      if (log.action === "emailed") return { text: log.summary, icon: Send, tone: "text-brand-dark" };
      break;
    case "equipment":
      if (to === "available" && (from === "hired_out" || from === "reserved")) return { text: `Equipment returned: ${label}`, icon: Truck, tone: "text-success" };
      if (to === "hired_out") return { text: `${label} hired out`, icon: Truck, tone: "text-brand-dark" };
      if (to) return { text: `${label}: ${from?.replace(/_/g, " ")} → ${to.replace(/_/g, " ")}`, icon: Truck, tone: "text-ink-3" };
      if (log.action === "rate_changed") return { text: `Rates changed on ${label}`, icon: Banknote, tone: "text-warning" };
      if (log.action === "created") return { text: `Equipment added: ${label}`, icon: Truck, tone: "text-info" };
      break;
    case "customer":
      if (log.action === "created") return { text: `Customer added: ${label}`, icon: Building2, tone: "text-info" };
      break;
    case "job_equipment":
      if (log.action === "rate_changed") return { text: "Agreed equipment rate changed on job", icon: Banknote, tone: "text-warning" };
      break;
    case "settings":
      return { text: log.summary, icon: Settings, tone: "text-ink-3" };
  }
  return { text: log.summary, icon: Activity, tone: "text-muted" };
}

export function ActivityList({ logs, compact }: { logs: ActivityLog[]; compact?: boolean }) {
  if (!logs.length) return <p className="px-1 py-3 text-sm text-muted">No activity yet.</p>;
  return (
    <ol className="relative">
      {logs.map((log) => {
        const d = describe(log);
        if (!d) return null;
        const Icon = d.icon;
        const href = log.entity_id && ENTITY_HREF[log.entity_type]?.(log.entity_id);
        return (
          <li key={log.id} className="flex gap-3 py-2">
            <span className={`mt-0.5 shrink-0 ${d.tone}`}><Icon className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-ink">{href ? <Link href={href} className="hover:underline">{d.text}</Link> : d.text}</p>
              <p className="text-xs text-muted" title={formatDateTime(log.occurred_at)}>
                {compact ? relativeTime(log.occurred_at) : formatDateTime(log.occurred_at)} · {log.actor_name ?? "System"}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Audit actions worth showing as operational activity (filters out field-level noise). */
export const ACTIVITY_FILTER =
  "and(entity_type.in.(job,job_card,invoice,equipment,customer),action.in.(created,status_changed,generated,approved,sent,payment_recorded,cancelled,returned,override,emailed))";
