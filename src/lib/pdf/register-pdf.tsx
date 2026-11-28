import "server-only";
import { Document, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { C, money, s, type PdfCompany } from "./shared";
import { formatDate } from "@/lib/format";

export interface RegisterRow { number: string; date: string; customer: string; job: string; po: string | null; status: string; subtotal: number; vat: number; total: number; paid: number }

function RegisterDoc({ co, rows, title }: { co: PdfCompany; rows: RegisterRow[]; title: string }) {
  const sum = (k: keyof RegisterRow) => rows.reduce((a, r) => a + Number(r[k] ?? 0), 0);
  return (
    <Document title={title} author={co.name}>
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={s.stripe} />
        <View style={s.band}>
          <Text style={s.company}>{co.name}</Text>
          <Text style={[s.docTitle, { fontSize: 14 }]}>{title}</Text>
        </View>
        <View style={s.body}>
          <View style={s.tableHead}>
            {["Invoice", "Date", "Customer", "Job", "PO", "Status", "Excl. VAT", "VAT", "Total", "Paid"].map((h, i) => (
              <Text key={h} style={[s.th, { width: [70, 60, 170, 75, 75, 70, 70, 60, 75, 70][i], textAlign: i >= 6 ? "right" : "left" }]}>{h}</Text>
            ))}
          </View>
          {rows.map((r) => (
            <View key={r.number} style={s.tr} wrap={false}>
              <Text style={[s.bold, { width: 70 }]}>{r.number}</Text>
              <Text style={{ width: 60 }}>{formatDate(r.date)}</Text>
              <Text style={{ width: 170 }}>{r.customer}</Text>
              <Text style={{ width: 75 }}>{r.job}</Text>
              <Text style={{ width: 75 }}>{r.po ?? ""}</Text>
              <Text style={{ width: 70 }}>{r.status.replace(/_/g, " ")}</Text>
              <Text style={{ width: 70, textAlign: "right" }}>{money(r.subtotal)}</Text>
              <Text style={{ width: 60, textAlign: "right" }}>{money(r.vat)}</Text>
              <Text style={[s.bold, { width: 75, textAlign: "right" }]}>{money(r.total)}</Text>
              <Text style={{ width: 70, textAlign: "right" }}>{money(r.paid)}</Text>
            </View>
          ))}
          <View style={[s.tr, { borderBottomColor: C.ink, borderTopWidth: 1, borderTopColor: C.ink }]}>
            <Text style={[s.bold, { width: 520 }]}>{rows.length} invoices</Text>
            <Text style={[s.bold, { width: 70, textAlign: "right" }]}>{money(sum("subtotal"))}</Text>
            <Text style={[s.bold, { width: 60, textAlign: "right" }]}>{money(sum("vat"))}</Text>
            <Text style={[s.bold, { width: 75, textAlign: "right" }]}>{money(sum("total"))}</Text>
            <Text style={[s.bold, { width: 70, textAlign: "right" }]}>{money(sum("paid"))}</Text>
          </View>
        </View>
        <View style={s.footer} fixed>
          <Text>Generated {new Date().toISOString().slice(0, 10)} — {co.name}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export function renderRegisterPdf(co: PdfCompany, rows: RegisterRow[], title: string) {
  return renderToBuffer(<RegisterDoc co={co} rows={rows} title={title} />);
}
