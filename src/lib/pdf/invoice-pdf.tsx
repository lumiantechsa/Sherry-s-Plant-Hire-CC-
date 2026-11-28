/* eslint-disable jsx-a11y/alt-text -- react-pdf <Image> has no alt prop */
import "server-only";
import { Document, Image, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { C, money, s, splitCompanyName, type PdfCompany } from "./shared";
import { formatDate } from "@/lib/format";

export interface PdfInvoice {
  invoiceNumber: string | null;
  status: string;
  invoiceDate: string;
  dueDate: string | null;
  customerName: string;
  customerVat: string | null;
  customerReg: string | null;
  billingAddress: string | null;
  contactPerson: string | null;
  jobNumber: string;
  po: string | null;
  customerRef: string | null;
  siteName: string | null;
  siteAddress: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  description: string | null;
  notes: string | null;
  lines: { description: string; quantity: number; unit: string | null; unitPrice: number; amount: number }[];
  subtotal: number;
  vatRate: number;
  vatAmount: number;
  total: number;
  amountPaid: number;
}

function InvoiceDoc({ co, inv }: { co: PdfCompany; inv: PdfInvoice }) {
  const isDraft = !inv.invoiceNumber || inv.status === "draft" || inv.status === "awaiting_approval";
  const cancelled = inv.status === "cancelled";
  const n = splitCompanyName(co.name);
  const balance = inv.total - inv.amountPaid;
  return (
    <Document title={`Invoice ${inv.invoiceNumber ?? "DRAFT"}`} author={co.name}>
      <Page size="A4" style={s.page}>
        <View style={s.stripe} />
        <View style={s.band}>
          <View>
            {co.logo ? (
              <Image src={co.logo} style={{ height: 40, maxWidth: 220, objectFit: "contain" }} />
            ) : (
              <Text style={s.company}>{n.a}<Text style={s.companyAccent}>{n.b}</Text>{n.c}</Text>
            )}
            <Text style={s.tagline}>{co.tagline}</Text>
          </View>
          <View>
            <Text style={s.docTitle}>{isDraft ? "Draft invoice" : "Tax invoice"}</Text>
            <Text style={s.docNumber}>{inv.invoiceNumber ?? "Not yet numbered"}</Text>
          </View>
        </View>

        {(isDraft || cancelled) && <Text style={s.watermark}>{cancelled ? "CANCELLED" : "DRAFT"}</Text>}

        <View style={s.body}>
          <View style={[s.row, { marginBottom: 14 }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={s.label}>From</Text>
              <Text style={s.bold}>{co.name}</Text>
              {co.address && <Text>{co.address}</Text>}
              {co.phone && <Text>Tel: {co.phone}</Text>}
              {co.email && <Text>{co.email}</Text>}
              {co.vatNumber && <Text>VAT No: {co.vatNumber}</Text>}
              {co.registrationNumber && <Text>Reg No: {co.registrationNumber}</Text>}
            </View>
            <View style={{ width: 210 }}>
              {[
                ["Invoice date", formatDate(inv.invoiceDate)],
                ["Due date", formatDate(inv.dueDate)],
                ["Job number", inv.jobNumber],
                ["Purchase order", inv.po],
                ["Customer ref", inv.customerRef],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <View key={k} style={[s.row, { justifyContent: "space-between", paddingVertical: 2, borderBottomWidth: 1, borderBottomColor: C.line }]}>
                    <Text style={{ color: C.muted }}>{k}</Text>
                    <Text style={s.bold}>{v}</Text>
                  </View>
                ))}
            </View>
          </View>

          <View style={[s.row, { marginBottom: 14, gap: 10 }]}>
            <View style={[s.box, { flex: 1 }]}>
              <Text style={s.label}>Bill to</Text>
              <Text style={[s.bold, { fontSize: 10 }]}>{inv.customerName}</Text>
              {inv.contactPerson && <Text>Attn: {inv.contactPerson}</Text>}
              {inv.billingAddress && <Text>{inv.billingAddress}</Text>}
              {inv.customerVat && <Text>VAT No: {inv.customerVat}</Text>}
              {inv.customerReg && <Text>Reg No: {inv.customerReg}</Text>}
            </View>
            <View style={[s.box, { flex: 1 }]}>
              <Text style={s.label}>Site / hire period</Text>
              {inv.siteName && <Text style={s.bold}>{inv.siteName}</Text>}
              {inv.siteAddress && <Text>{inv.siteAddress}</Text>}
              {inv.periodStart && (
                <Text style={{ marginTop: 3 }}>
                  {formatDate(inv.periodStart)}
                  {inv.periodEnd && inv.periodEnd !== inv.periodStart ? ` – ${formatDate(inv.periodEnd)}` : ""}
                </Text>
              )}
            </View>
          </View>

          {inv.description && (
            <View style={{ marginBottom: 10 }}>
              <Text style={s.label}>Description of work</Text>
              <Text>{inv.description}</Text>
            </View>
          )}

          <View style={s.tableHead}>
            <Text style={[s.th, { flex: 1 }]}>Description</Text>
            <Text style={[s.th, { width: 50, textAlign: "right" }]}>Qty</Text>
            <Text style={[s.th, { width: 40, textAlign: "right" }]}>Unit</Text>
            <Text style={[s.th, { width: 70, textAlign: "right" }]}>Rate</Text>
            <Text style={[s.th, { width: 80, textAlign: "right" }]}>Amount</Text>
          </View>
          {inv.lines.map((l, i) => (
            <View key={i} style={s.tr} wrap={false}>
              <Text style={{ flex: 1, paddingRight: 6 }}>{l.description}</Text>
              <Text style={{ width: 50, textAlign: "right" }}>{Number(l.quantity).toFixed(2).replace(/\.00$/, "")}</Text>
              <Text style={{ width: 40, textAlign: "right", color: C.muted }}>{l.unit ?? ""}</Text>
              <Text style={{ width: 70, textAlign: "right" }}>{money(l.unitPrice)}</Text>
              <Text style={[s.bold, { width: 80, textAlign: "right" }]}>{money(l.amount)}</Text>
            </View>
          ))}

          <View style={[s.row, { marginTop: 10 }]} wrap={false}>
            <View style={{ flex: 1, paddingRight: 16 }}>
              {(co.bank.name || co.bank.accountNumber) && (
                <View style={[s.box, { backgroundColor: C.canvas, borderColor: C.canvas }]}>
                  <Text style={s.label}>Banking details</Text>
                  {co.bank.accountName && <Text>Account name: {co.bank.accountName}</Text>}
                  {co.bank.name && <Text>Bank: {co.bank.name}</Text>}
                  {co.bank.accountNumber && <Text>Account no: {co.bank.accountNumber}</Text>}
                  {co.bank.branchCode && <Text>Branch code: {co.bank.branchCode}</Text>}
                  {co.bank.accountType && <Text>Account type: {co.bank.accountType}</Text>}
                  <Text style={[s.bold, { marginTop: 3 }]}>Reference: {inv.invoiceNumber ?? inv.jobNumber}</Text>
                </View>
              )}
            </View>
            <View style={{ width: 210 }}>
              <TotalRow label="Subtotal (excl. VAT)" value={money(inv.subtotal)} />
              <TotalRow label={`VAT @ ${Number(inv.vatRate)}%`} value={money(inv.vatAmount)} />
              <View style={[s.row, { justifyContent: "space-between", backgroundColor: C.ink, paddingVertical: 6, paddingHorizontal: 6, marginTop: 3 }]}>
                <Text style={[s.bold, { color: "#ffffff", fontSize: 11 }]}>TOTAL</Text>
                <Text style={[s.bold, { color: C.brand, fontSize: 11 }]}>{money(inv.total)}</Text>
              </View>
              {inv.amountPaid > 0 && (
                <>
                  <TotalRow label="Paid" value={`- ${money(inv.amountPaid)}`} />
                  <TotalRow label="Balance due" value={money(balance)} bold />
                </>
              )}
            </View>
          </View>

          {inv.notes && (
            <View style={{ marginTop: 12 }}>
              <Text style={s.label}>Notes</Text>
              <Text>{inv.notes}</Text>
            </View>
          )}
          {co.terms && (
            <View style={{ marginTop: 12 }}>
              <Text style={s.label}>Terms</Text>
              <Text style={{ color: C.muted }}>{co.terms}</Text>
            </View>
          )}
        </View>

        <View style={s.footer} fixed>
          <Text>{co.footer ?? `${co.name} — ${co.tagline}`}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

function TotalRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={[s.row, { justifyContent: "space-between", paddingVertical: 3, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: C.line }]}>
      <Text style={bold ? s.bold : { color: C.muted }}>{label}</Text>
      <Text style={s.bold}>{value}</Text>
    </View>
  );
}

export function renderInvoicePdf(co: PdfCompany, inv: PdfInvoice) {
  return renderToBuffer(<InvoiceDoc co={co} inv={inv} />);
}
