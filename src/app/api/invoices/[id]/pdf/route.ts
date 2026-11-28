import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadInvoiceForPdf } from "@/lib/pdf/data";
import { loadPdfCompany } from "@/lib/pdf/shared";
import { renderInvoicePdf } from "@/lib/pdf/invoice-pdf";

export const runtime = "nodejs";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || !isStaff(user.role)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const parsed = z.uuid().safeParse((await params).id);
  if (!parsed.success) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const supabase = await createClient();
  const [inv, co] = await Promise.all([loadInvoiceForPdf(supabase, parsed.data), loadPdfCompany(supabase)]);
  if (!inv) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const pdf = await renderInvoicePdf(co, inv);
  const name = `${inv.invoiceNumber ?? `DRAFT-${inv.jobNumber}`}.pdf`;
  const download = request.nextUrl.searchParams.get("download") === "1";
  if (inv.invoiceNumber) {
    await supabase.rpc("log_activity", {
      p_entity_type: "invoice", p_entity_id: parsed.data, p_entity_label: inv.invoiceNumber, p_action: "pdf_exported", p_summary: `Invoice ${inv.invoiceNumber} PDF exported`,
    });
  }
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
