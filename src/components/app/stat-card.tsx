import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function StatCard({ label, value, href, icon: Icon, highlight, hint }: {
  label: string;
  value: React.ReactNode;
  href?: string;
  icon?: LucideIcon;
  highlight?: boolean;
  hint?: React.ReactNode;
}) {
  const body = (
    <div
      className={cn(
        "group relative h-full overflow-hidden rounded-lg border bg-white px-4 py-3 transition-colors",
        highlight ? "border-brand bg-brand-50/60" : "border-line",
        href && "hover:border-ink-3",
      )}
    >
      {highlight && <div className="absolute inset-y-0 left-0 w-1 bg-brand" aria-hidden />}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted">{label}</span>
        {Icon && <Icon className={cn("h-4 w-4", highlight ? "text-brand-dark" : "text-muted/70")} />}
      </div>
      <div className="mt-1.5 font-display text-[28px] font-bold leading-none text-ink tabular">{value}</div>
      {hint && <div className="mt-1.5 text-xs text-muted">{hint}</div>}
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}
