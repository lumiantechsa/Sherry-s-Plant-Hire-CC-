import { ClipboardCheck, FileText, Truck } from "lucide-react";
import { Brand } from "@/components/app/brand";
import type { Branding } from "@/lib/branding";

export function AuthShell({ branding, children }: { branding: Branding; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative flex flex-col justify-between overflow-hidden bg-ink px-6 py-8 text-white sm:px-10 lg:py-12">
        <div className="hazard-stripe absolute inset-x-0 top-0 h-2" aria-hidden />
        <Brand name={branding.companyName} logoUrl={branding.logoUrl} size="lg" />
        <div className="my-10 hidden max-w-md lg:block">
          <p className="font-display text-4xl font-bold uppercase leading-tight tracking-wide">
            From job card to invoice — <span className="text-brand">without retyping a thing.</span>
          </p>
          <ul className="mt-8 space-y-4 text-white/80">
            <li className="flex gap-3"><Truck className="mt-0.5 h-5 w-5 text-brand" /> Book plant, assign operators, track every machine.</li>
            <li className="flex gap-3"><ClipboardCheck className="mt-0.5 h-5 w-5 text-brand" /> Operators complete and sign digital job cards on site.</li>
            <li className="flex gap-3"><FileText className="mt-0.5 h-5 w-5 text-brand" /> Approved hours become invoice drafts automatically.</li>
          </ul>
        </div>
        <p className="mt-6 font-display text-sm font-semibold uppercase tracking-[0.2em] text-brand lg:mt-0">{branding.tagline}</p>
      </aside>
      <main className="flex items-center justify-center bg-canvas px-5 py-10">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
