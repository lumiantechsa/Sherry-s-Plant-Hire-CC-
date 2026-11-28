import { cn } from "@/lib/utils";

/**
 * Typographic lockup used until the official logo is uploaded in Settings.
 * When a logo is configured it is shown instead — no invented logo artwork.
 */
export function Brand({ logoUrl, name, tagline, tone = "light", size = "md", className, compact }: {
  compact?: boolean;
  logoUrl?: string | null;
  name: string;
  tagline?: string | null;
  tone?: "light" | "dark";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const nameParts = splitName(name);
  return (
    <div className={cn("flex items-center gap-3", className)}>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt={name} className={cn("w-auto object-contain", size === "lg" ? "h-16" : size === "md" ? "h-10" : "h-8")} />
      ) : (
        <div className="leading-none">
          <div
            className={cn(
              "font-display font-bold uppercase tracking-wide",
              tone === "light" ? "text-white" : "text-ink",
              compact ? "text-base whitespace-nowrap" : size === "lg" ? "text-4xl" : size === "md" ? "text-xl" : "text-lg",
            )}
          >
            {nameParts.main}
            {nameParts.suffix && <span className="text-brand"> {nameParts.suffix}</span>}
          </div>
          {nameParts.sub && !compact && (
            <div className={cn("mt-1 font-display font-semibold uppercase tracking-[0.25em]", tone === "light" ? "text-white/60" : "text-muted", size === "lg" ? "text-sm" : "text-[10px]")}>
              {nameParts.sub}
            </div>
          )}
        </div>
      )}
      {tagline && size === "lg" && <span className="sr-only">{tagline}</span>}
    </div>
  );
}

function splitName(name: string) {
  // "Sherry's Plant Hire CC" → main "Sherry's", suffix "Plant Hire", sub "CC"
  const m = name.match(/^(.+?)\s+(Plant Hire)\s*(.*)$/i);
  if (m) return { main: m[1], suffix: m[2], sub: m[3] || null };
  return { main: name, suffix: null, sub: null };
}
