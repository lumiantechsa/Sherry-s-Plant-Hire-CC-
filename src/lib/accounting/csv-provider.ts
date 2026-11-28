import { parseCsv, toCsv } from "@/lib/csv";
import type { AccountingCustomer, AccountingInvoice, AccountingProvider, PaymentUpdate } from "./types";

const stamp = () => new Date().toISOString().slice(0, 10);

/**
 * Generic CSV provider. Line-level layout maps cleanly onto the invoice
 * import templates used by most accounting packages (one row per line,
 * invoice header repeated).
 */
export const csvProvider: AccountingProvider = {
  id: "csv",
  label: "CSV export",
  description: "Universal CSV files for import into any accounting package.",
  live: false,

  async exportInvoices(invoices: AccountingInvoice[]) {
    const rows: (string | number | null)[][] = [
      ["InvoiceNumber", "InvoiceDate", "DueDate", "Status", "CustomerName", "CustomerVATNumber", "CustomerEmail", "JobNumber", "PONumber", "LineDescription", "Quantity", "Unit", "UnitPriceExclVAT", "LineAmountExclVAT", "VATRate", "InvoiceSubtotal", "InvoiceVAT", "InvoiceTotal", "AmountPaid"],
    ];
    for (const inv of invoices) {
      for (const l of inv.lines) {
        rows.push([
          inv.invoiceNumber, inv.invoiceDate, inv.dueDate, inv.status, inv.customerName, inv.customerVatNumber, inv.customerEmail, inv.jobNumber, inv.purchaseOrderNumber,
          l.description, l.quantity, l.unit, l.unitPrice.toFixed(2), l.amount.toFixed(2), inv.vatRate, inv.subtotal.toFixed(2), inv.vatAmount.toFixed(2), inv.total.toFixed(2), inv.amountPaid.toFixed(2),
        ]);
      }
    }
    return { filename: `sph-invoices-${stamp()}.csv`, contentType: "text/csv; charset=utf-8", body: "﻿" + toCsv(rows) };
  },

  async exportCustomers(customers: AccountingCustomer[]) {
    const rows: (string | number | null)[][] = [
      ["CustomerName", "ContactPerson", "Email", "BillingEmail", "Phone", "VATNumber", "RegistrationNumber", "Address", "BillingAddress", "PaymentTermsDays"],
      ...customers.map((c) => [c.name, c.contactPerson, c.email, c.billingEmail, c.phone, c.vatNumber, c.registrationNumber, c.address?.replace(/\n/g, ", ") ?? null, c.billingAddress?.replace(/\n/g, ", ") ?? null, c.paymentTermsDays]),
    ];
    return { filename: `sph-customers-${stamp()}.csv`, contentType: "text/csv; charset=utf-8", body: "﻿" + toCsv(rows) };
  },

  /** Expects a header row containing InvoiceNumber and AmountPaid (PaidDate optional). */
  parsePaymentImport(fileText: string): PaymentUpdate[] {
    const rows = parseCsv(fileText.replace(/^﻿/, ""));
    if (rows.length < 2) throw new Error("The file has no data rows.");
    const header = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z]/g, ""));
    const iNum = header.findIndex((h) => h === "invoicenumber" || h === "invoice" || h === "invoiceno");
    const iAmt = header.findIndex((h) => h === "amountpaid" || h === "paid" || h === "amount");
    const iDate = header.findIndex((h) => h === "paiddate" || h === "datepaid" || h === "paymentdate" || h === "date");
    if (iNum < 0 || iAmt < 0) throw new Error("Columns InvoiceNumber and AmountPaid are required.");
    return rows.slice(1).map((r, n) => {
      const amount = Number(String(r[iAmt] ?? "").replace(/[R\s,]/g, ""));
      if (!Number.isFinite(amount) || amount < 0) throw new Error(`Row ${n + 2}: invalid amount “${r[iAmt]}”.`);
      const date = iDate >= 0 ? (r[iDate] ?? "").trim() : "";
      return { invoiceNumber: (r[iNum] ?? "").trim(), amountPaid: amount, paidAt: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null };
    }).filter((p) => p.invoiceNumber);
  },
};
