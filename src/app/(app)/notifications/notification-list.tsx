"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, ClipboardCheck, FileText, Truck, Briefcase, AlertTriangle, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { markNotificationsRead, openNotification } from "@/lib/actions/notifications";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";

interface N { id: string; type: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string }

const ICON: Record<string, typeof Bell> = {
  job_assigned: Briefcase,
  job_starts_today: CalendarClock,
  job_card_submitted: ClipboardCheck,
  job_card_incomplete: AlertTriangle,
  job_card_returned: AlertTriangle,
  signature_missing: AlertTriangle,
  job_completed: ClipboardCheck,
  job_ready_to_invoice: FileText,
  invoice_awaiting_approval: FileText,
  equipment_status: Truck,
};

export function NotificationList({ items }: { items: N[] }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const unread = items.filter((n) => !n.read_at).length;
  return (
    <div>
      <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
        <p className="text-sm text-muted">{unread} unread</p>
        <Button variant="outline" size="sm" disabled={!unread || pending} onClick={() => start(async () => { await markNotificationsRead(); router.refresh(); })}>
          <CheckCheck /> Mark all read
        </Button>
      </div>
      <ul className="divide-y divide-line">
        {items.map((n) => {
          const Icon = ICON[n.type] ?? Bell;
          return (
            <li key={n.id}>
              <button
                type="button"
                className={cn("flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left hover:bg-canvas sm:px-5", !n.read_at && "bg-brand-50/50")}
                onClick={() => start(async () => { const r = await openNotification(n.id); if (r?.redirectTo) router.push(r.redirectTo); })}
              >
                <span className={cn("mt-0.5 rounded-full p-2", n.read_at ? "bg-canvas text-muted" : "bg-ink text-brand")}><Icon className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-sm", n.read_at ? "text-ink-2" : "font-semibold text-ink")}>{n.title}</span>
                  {n.body && <span className="block text-sm text-muted">{n.body}</span>}
                  <span className="block text-xs text-muted">{relativeTime(n.created_at)}</span>
                </span>
                {!n.read_at && <span className="mt-2 h-2 w-2 rounded-full bg-brand" aria-label="Unread" />}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
