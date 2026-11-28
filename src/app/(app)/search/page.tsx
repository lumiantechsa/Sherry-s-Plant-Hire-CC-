import Link from "next/link";
import type { Metadata } from "next";
import { Search } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { Card } from "@/components/ui/card";
import { requireUser, STAFF } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { globalSearch } from "@/lib/search";

export const metadata: Metadata = { title: "Search" };

const GROUP_LABEL = { job: "Jobs", customer: "Customers", invoice: "Invoices", equipment: "Equipment", job_card: "Job cards" } as const;

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser(STAFF);
  const { q = "" } = await searchParams;
  const supabase = await createClient();
  const results = await globalSearch(supabase, q, 20);
  const groups = Object.entries(GROUP_LABEL)
    .map(([type, label]) => ({ type, label, items: results.filter((r) => r.type === type) }))
    .filter((g) => g.items.length);

  return (
    <div>
      <PageHeader title="Search" subtitle={q ? `Results for “${q}”` : "Use the search bar above"} />
      {groups.length === 0 ? (
        <Card>
          <EmptyState icon={Search} title="No results" description="Try a job number (SPH-2026-0001), invoice number, PO number, registration or customer name." />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((g) => (
            <Card key={g.type}>
              <div className="border-b border-line px-5 py-3 font-display text-[17px] font-bold uppercase tracking-wide">
                {g.label} <span className="text-muted">({g.items.length})</span>
              </div>
              <ul className="divide-y divide-line">
                {g.items.map((r) => (
                  <li key={r.id}>
                    <Link href={r.href} className="block px-5 py-2.5 hover:bg-canvas">
                      <span className="block text-sm font-semibold text-ink">{r.title}</span>
                      <span className="block text-xs text-muted">{r.subtitle}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
