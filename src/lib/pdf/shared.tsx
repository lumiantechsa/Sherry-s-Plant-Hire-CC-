import "server-only";
import { StyleSheet } from "@react-pdf/renderer";
import type { SupabaseServer } from "@/lib/supabase/server";
import { publicLogoUrl } from "@/lib/branding";

export const C = {
  ink: "#1f2328",
  ink2: "#2d3339",
  brand: "#f2b705",
  muted: "#6b7280",
  line: "#e3e6ea",
  canvas: "#f5f6f7",
  text: "#1b1f23",
};

export const s = StyleSheet.create({
  page: { fontFamily: "Helvetica", fontSize: 9, color: C.text, paddingBottom: 56 },
  band: { backgroundColor: C.ink, paddingHorizontal: 36, paddingVertical: 18, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  stripe: { height: 5, backgroundColor: C.brand },
  company: { color: "#ffffff", fontSize: 18, fontFamily: "Helvetica-Bold", textTransform: "uppercase", letterSpacing: 0.5 },
  companyAccent: { color: C.brand },
  tagline: { color: "#c9cdd2", fontSize: 8, marginTop: 3, letterSpacing: 1, textTransform: "uppercase" },
  docTitle: { color: C.brand, fontSize: 20, fontFamily: "Helvetica-Bold", textTransform: "uppercase", textAlign: "right" },
  docNumber: { color: "#ffffff", fontSize: 10, textAlign: "right", marginTop: 2 },
  body: { paddingHorizontal: 36, paddingTop: 18 },
  row: { flexDirection: "row" },
  label: { fontSize: 7, color: C.muted, textTransform: "uppercase", letterSpacing: 0.6, fontFamily: "Helvetica-Bold", marginBottom: 2 },
  bold: { fontFamily: "Helvetica-Bold" },
  box: { borderWidth: 1, borderColor: C.line, borderRadius: 3, padding: 8 },
  th: { fontSize: 7, color: C.muted, textTransform: "uppercase", fontFamily: "Helvetica-Bold", letterSpacing: 0.5 },
  tableHead: { flexDirection: "row", backgroundColor: C.canvas, borderBottomWidth: 1, borderBottomColor: C.ink, paddingVertical: 5, paddingHorizontal: 6 },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: 6, paddingHorizontal: 6 },
  footer: { position: "absolute", bottom: 20, left: 36, right: 36, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: C.muted },
  watermark: { position: "absolute", top: 330, left: 120, fontSize: 96, color: "#f2b705", opacity: 0.16, fontFamily: "Helvetica-Bold", transform: "rotate(-30deg)" },
});

export interface PdfCompany {
  name: string;
  tagline: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  vatNumber: string | null;
  registrationNumber: string | null;
  bank: { name: string | null; accountName: string | null; accountNumber: string | null; branchCode: string | null; accountType: string | null };
  footer: string | null;
  terms: string | null;
  logo: { data: Buffer; format: "png" | "jpg" } | null;
}

export async function loadPdfCompany(supabase: SupabaseServer): Promise<PdfCompany> {
  const { data: st } = await supabase.from("company_settings").select("*").eq("id", 1).single();
  let logo: PdfCompany["logo"] = null;
  const url = publicLogoUrl(st?.logo_path);
  if (url && /\.(png|jpe?g)$/i.test(st?.logo_path ?? "")) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.ok) logo = { data: Buffer.from(await res.arrayBuffer()), format: /\.png$/i.test(st!.logo_path!) ? "png" : "jpg" };
    } catch {
      logo = null;
    }
  }
  return {
    name: st?.company_name ?? "Sherry's Plant Hire CC",
    tagline: st?.tagline ?? "",
    address: st?.address ?? null,
    phone: st?.phone ?? null,
    email: st?.email ?? null,
    website: st?.website ?? null,
    vatNumber: st?.vat_number ?? null,
    registrationNumber: st?.registration_number ?? null,
    bank: { name: st?.bank_name ?? null, accountName: st?.bank_account_name ?? null, accountNumber: st?.bank_account_number ?? null, branchCode: st?.bank_branch_code ?? null, accountType: st?.bank_account_type ?? null },
    footer: st?.invoice_footer ?? null,
    terms: st?.invoice_terms ?? null,
    logo,
  };
}

export function splitCompanyName(name: string) {
  const m = name.match(/^(.+?)\s+(Plant Hire)(.*)$/i);
  return m ? { a: `${m[1]} `, b: m[2], c: m[3] } : { a: name, b: "", c: "" };
}

export const money = (n: number | string | null | undefined) =>
  `R ${Number(n ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
