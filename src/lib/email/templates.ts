import { formatDate, formatMoney } from "@/lib/format";

export function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface EmailBrand {
  companyName: string;
  tagline: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  logoUrl: string | null;
}

function layout(brand: EmailBrand, title: string, body: string) {
  const header = brand.logoUrl
    ? `<img src="${esc(brand.logoUrl)}" alt="${esc(brand.companyName)}" height="44" style="display:block;height:44px">`
    : `<span style="font-family:Arial,sans-serif;font-size:20px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#ffffff">${esc(brand.companyName)}</span>`;
  return `<!doctype html><html><body style="margin:0;background:#f5f6f7;font-family:Arial,Helvetica,sans-serif;color:#1b1f23">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f6f7;padding:24px 0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid #e3e6ea">
<tr><td style="background:#f2b705;height:6px;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="background:#1f2328;padding:18px 24px">${header}</td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0 0 16px;font-size:20px;text-transform:uppercase;letter-spacing:.5px;color:#1f2328">${esc(title)}</h1>
${body}
</td></tr>
<tr><td style="border-top:1px solid #e3e6ea;padding:16px 24px;font-size:12px;color:#6b7280">
<strong style="color:#1f2328">${esc(brand.companyName)}</strong> — ${esc(brand.tagline)}<br>
${[brand.phone, brand.email].filter(Boolean).map(esc).join(" · ")}${brand.address ? `<br>${esc(brand.address).replace(/\n/g, ", ")}` : ""}
</td></tr></table></td></tr></table></body></html>`;
}

function rows(pairs: [string, unknown][]) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:14px;margin:0 0 16px">${pairs
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `<tr><td style="padding:6px 0;color:#6b7280;width:40%">${esc(k)}</td><td style="padding:6px 0;font-weight:bold">${esc(v)}</td></tr>`)
    .join("")}</table>`;
}

const p = (text: string) => `<p style="font-size:14px;line-height:1.55;margin:0 0 14px">${text}</p>`;

export function jobConfirmationEmail(brand: EmailBrand, d: {
  contactName: string | null;
  jobNumber: string;
  site: string | null;
  siteAddress: string | null;
  startDate: string | null;
  startTime: string | null;
  equipment: string[];
  operator: string | null;
  po: string | null;
  notes: string | null;
}) {
  const subject = `Booking confirmation ${d.jobNumber} — ${brand.companyName}`;
  const html = layout(
    brand,
    "Hire booking confirmed",
    p(`Good day${d.contactName ? ` ${esc(d.contactName)}` : ""},`) +
      p("Thank you for your booking. Please find the details of your plant hire below.") +
      rows([
        ["Job number", d.jobNumber],
        ["Site", d.site],
        ["Site address", d.siteAddress],
        ["Start", `${formatDate(d.startDate)}${d.startTime ? ` at ${d.startTime.slice(0, 5)}` : ""}`],
        ["Equipment", d.equipment.join(", ")],
        ["Operator / driver", d.operator],
        ["Your PO number", d.po],
      ]) +
      (d.notes ? p(`<strong>Notes:</strong> ${esc(d.notes)}`) : "") +
      p("Please ensure safe site access is available on arrival. Contact us if anything changes."),
  );
  return { subject, html };
}

export function jobCardEmail(brand: EmailBrand, d: { contactName: string | null; cardNumber: string; jobNumber: string; workDate: string; hours: string; site: string | null }) {
  const subject = `Job card ${d.cardNumber} (${d.jobNumber}) — ${brand.companyName}`;
  const html = layout(
    brand,
    "Signed job card",
    p(`Good day${d.contactName ? ` ${esc(d.contactName)}` : ""},`) +
      p("Attached is a copy of the signed job card for your records.") +
      rows([
        ["Job card", d.cardNumber],
        ["Job number", d.jobNumber],
        ["Date", formatDate(d.workDate)],
        ["Site", d.site],
        ["Hours worked", d.hours],
      ]),
  );
  return { subject, html };
}

export function invoiceEmail(brand: EmailBrand, d: {
  contactName: string | null;
  invoiceNumber: string;
  jobNumber: string;
  total: number;
  dueDate: string | null;
  po: string | null;
  reminder?: boolean;
  balance?: number;
}) {
  const subject = d.reminder
    ? `Payment reminder: invoice ${d.invoiceNumber} — ${brand.companyName}`
    : `Invoice ${d.invoiceNumber} (${d.jobNumber}) — ${brand.companyName}`;
  const html = layout(
    brand,
    d.reminder ? "Friendly payment reminder" : `Invoice ${d.invoiceNumber}`,
    p(`Good day${d.contactName ? ` ${esc(d.contactName)}` : ""},`) +
      p(
        d.reminder
          ? `This is a friendly reminder that invoice <strong>${esc(d.invoiceNumber)}</strong> has an outstanding balance. A copy is attached.`
          : `Please find attached invoice <strong>${esc(d.invoiceNumber)}</strong> for job ${esc(d.jobNumber)}.`,
      ) +
      rows([
        ["Invoice number", d.invoiceNumber],
        ["Job number", d.jobNumber],
        ["Your PO number", d.po],
        [d.reminder ? "Balance due" : "Amount due", formatMoney(d.reminder ? (d.balance ?? d.total) : d.total)],
        ["Due date", formatDate(d.dueDate)],
      ]) +
      p("Please use the invoice number as your payment reference. Thank you for your business."),
  );
  return { subject, html };
}

export function htmlToText(html: string) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|tr|h1)>/gi, "\n")
    .replace(/<\/td>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n\s+\n/g, "\n\n")
    .trim();
}
