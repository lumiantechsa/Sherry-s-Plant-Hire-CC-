/* eslint-disable jsx-a11y/alt-text -- react-pdf <Image> has no alt prop */
import "server-only";
import { Document, Image, Page, Path, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { C, s, splitCompanyName, type PdfCompany } from "./shared";
import { formatDate, formatDateTime } from "@/lib/format";

export interface PdfJobCard {
  cardNumber: string;
  status: string;
  workDate: string;
  jobNumber: string;
  customerName: string;
  siteName: string | null;
  siteAddress: string | null;
  po: string | null;
  operatorName: string | null;
  arrival: string | null;
  start: string | null;
  finish: string | null;
  breakMinutes: number;
  travelMinutes: number;
  totalHours: number | null;
  fuel: string | null;
  siteNotes: string | null;
  operatorComments: string | null;
  customerComments: string | null;
  machines: { name: string; meterStart: number | null; meterFinish: number | null; hours: number | null; loads: number | null }[];
  extras: { type: string; description: string; quantity: number | null; unit: string | null }[];
  signatures: { type: "customer" | "operator"; name: string; signedAt: string; strokes: string; width: number; height: number; comment: string | null }[];
}

const t = (v: string | null) => (v ? v.slice(0, 5) : "—");
const n1 = (v: number | null) => (v == null ? "—" : Number(v).toFixed(1));

function JobCardDoc({ co, card }: { co: PdfCompany; card: PdfJobCard }) {
  const name = splitCompanyName(co.name);
  return (
    <Document title={`Job card ${card.cardNumber}`} author={co.name}>
      <Page size="A4" style={s.page}>
        <View style={s.stripe} />
        <View style={s.band}>
          <View>
            {co.logo ? <Image src={co.logo} style={{ height: 36, maxWidth: 200, objectFit: "contain" }} /> : <Text style={s.company}>{name.a}<Text style={s.companyAccent}>{name.b}</Text>{name.c}</Text>}
            <Text style={s.tagline}>{co.tagline}</Text>
          </View>
          <View>
            <Text style={s.docTitle}>Job card</Text>
            <Text style={s.docNumber}>{card.cardNumber} · {formatDate(card.workDate)}</Text>
          </View>
        </View>
        <View style={s.body}>
          <View style={[s.row, { gap: 10, marginBottom: 12 }]}>
            <View style={[s.box, { flex: 1 }]}>
              <Text style={s.label}>Customer</Text>
              <Text style={s.bold}>{card.customerName}</Text>
              <Text>Job {card.jobNumber}{card.po ? ` · PO ${card.po}` : ""}</Text>
            </View>
            <View style={[s.box, { flex: 1 }]}>
              <Text style={s.label}>Site</Text>
              <Text style={s.bold}>{card.siteName ?? "—"}</Text>
              {card.siteAddress && <Text>{card.siteAddress}</Text>}
            </View>
            <View style={[s.box, { width: 130 }]}>
              <Text style={s.label}>Operator</Text>
              <Text style={s.bold}>{card.operatorName ?? "—"}</Text>
            </View>
          </View>

          <View style={[s.row, { gap: 6, marginBottom: 12 }]}>
            {[
              ["Arrival", t(card.arrival)],
              ["Start", t(card.start)],
              ["Finish", t(card.finish)],
              ["Break", `${card.breakMinutes} min`],
              ["Travel", `${card.travelMinutes} min`],
              ["Hours worked", card.totalHours != null ? Number(card.totalHours).toFixed(2) : "—"],
            ].map(([k, v]) => (
              <View key={k} style={[s.box, { flex: 1, backgroundColor: k === "Hours worked" ? C.ink : "#ffffff", borderColor: k === "Hours worked" ? C.ink : C.line }]}>
                <Text style={[s.label, k === "Hours worked" ? { color: "#c9cdd2" } : {}]}>{k}</Text>
                <Text style={[s.bold, { fontSize: 12, color: k === "Hours worked" ? C.brand : C.text }]}>{v}</Text>
              </View>
            ))}
          </View>

          <View style={s.tableHead}>
            <Text style={[s.th, { flex: 1 }]}>Equipment</Text>
            <Text style={[s.th, { width: 70, textAlign: "right" }]}>Meter start</Text>
            <Text style={[s.th, { width: 70, textAlign: "right" }]}>Meter finish</Text>
            <Text style={[s.th, { width: 60, textAlign: "right" }]}>Hours</Text>
            <Text style={[s.th, { width: 45, textAlign: "right" }]}>Loads</Text>
          </View>
          {card.machines.map((m, i) => (
            <View key={i} style={s.tr}>
              <Text style={{ flex: 1 }}>{m.name}</Text>
              <Text style={{ width: 70, textAlign: "right" }}>{n1(m.meterStart)}</Text>
              <Text style={{ width: 70, textAlign: "right" }}>{n1(m.meterFinish)}</Text>
              <Text style={[s.bold, { width: 60, textAlign: "right" }]}>{n1(m.hours)}</Text>
              <Text style={{ width: 45, textAlign: "right" }}>{m.loads ?? "—"}</Text>
            </View>
          ))}
          {card.extras.length > 0 && (
            <View style={{ marginTop: 10 }}>
              <Text style={s.label}>Additional items</Text>
              {card.extras.map((x, i) => (
                <Text key={i}>{x.type}: {x.description} — {x.quantity ?? ""} {x.unit ?? ""}</Text>
              ))}
            </View>
          )}
          <View style={[s.row, { gap: 10, marginTop: 10 }]}>
            {[["Site notes", card.siteNotes], ["Operator comments", card.operatorComments], ["Customer comments", card.customerComments], ["Fuel", card.fuel]]
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <View key={k} style={{ flex: 1 }}>
                  <Text style={s.label}>{k}</Text>
                  <Text>{v}</Text>
                </View>
              ))}
          </View>

          <View style={[s.row, { gap: 10, marginTop: 18 }]} wrap={false}>
            {(["customer", "operator"] as const).map((type) => {
              const sig = card.signatures.find((x) => x.type === type);
              return (
                <View key={type} style={[s.box, { flex: 1, minHeight: 110 }]}>
                  <Text style={s.label}>{type === "customer" ? "Customer sign-off" : "Operator sign-off"}</Text>
                  {sig ? (
                    <>
                      <Svg viewBox={`0 0 ${sig.width} ${sig.height}`} style={{ height: 60, width: "100%" }}>
                        <Path d={sig.strokes} stroke={C.ink} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                      </Svg>
                      <Text style={s.bold}>{sig.name}</Text>
                      <Text style={{ color: C.muted }}>{formatDateTime(sig.signedAt)}</Text>
                      {sig.comment && <Text style={{ marginTop: 2 }}>“{sig.comment}”</Text>}
                    </>
                  ) : (
                    <Text style={{ color: C.muted, marginTop: 30 }}>Not signed</Text>
                  )}
                </View>
              );
            })}
          </View>
        </View>
        <View style={s.footer} fixed>
          <Text>{co.name} — {co.tagline}</Text>
          <Text>Status: {card.status}</Text>
        </View>
      </Page>
    </Document>
  );
}

export function renderJobCardPdf(co: PdfCompany, card: PdfJobCard) {
  return renderToBuffer(<JobCardDoc co={co} card={card} />);
}
