import * as React from "react";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/constants";

const tones: Record<Tone, string> = {
  neutral: "bg-canvas text-ink-3 border-line-strong",
  info: "bg-info-50 text-info border-info/25",
  success: "bg-success-50 text-success border-success/25",
  warning: "bg-warning-50 text-warning border-warning/30",
  danger: "bg-danger-50 text-danger border-danger/25",
  brand: "bg-brand-50 text-[#8a6400] border-brand/50",
  dark: "bg-ink text-white border-ink",
};

export function Badge({ tone = "neutral", className, children, dot = true }: {
  tone?: Tone;
  className?: string;
  children: React.ReactNode;
  dot?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-2 py-0.5 text-xs font-semibold", tones[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden />}
      {children}
    </span>
  );
}
