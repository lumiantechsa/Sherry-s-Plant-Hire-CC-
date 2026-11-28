import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadJobCardForPdf } from "@/lib/pdf/data";
import { loadPdfCompany } from "@/lib/pdf/shared";
import { renderJobCardPdf } from "@/lib/pdf/job-card-pdf";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = z.uuid().safeParse((await params).id);
  if (!parsed.success) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const supabase = await createClient();
  // RLS limits operators to their own job cards.
  const card = await loadJobCardForPdf(supabase, parsed.data);
  if (!card) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // Operators may not read company_settings directly; branding comes from get_branding.
  const co = user.role === "operator"
    ? await (async () => {
        const { data } = await supabase.rpc("get_branding");
        const b = Array.isArray(data) ? data[0] : data;
        return { name: b?.company_name ?? "Sherry's Plant Hire CC", tagline: b?.tagline ?? "", address: null, phone: b?.phone ?? null, email: null, website: null, vatNumber: null, registrationNumber: null, bank: { name: null, accountName: null, accountNumber: null, branchCode: null, accountType: null }, footer: null, terms: null, logo: null };
      })()
    : await loadPdfCompany(supabase);
  const pdf = await renderJobCardPdf(co, card);
  return new NextResponse(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${card.cardNumber}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
