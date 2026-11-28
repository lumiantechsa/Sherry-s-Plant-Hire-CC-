/**
 * Accounting integration layer.
 *
 * The client's accounting package is not yet confirmed, so the system talks to
 * accounting through this interface only. Add a provider (e.g. Sage Business
 * Cloud, Xero, QuickBooks) by implementing AccountingProvider and registering
 * it in ./index.ts — nothing else in the app needs to change.
 */
export interface AccountingInvoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string | null;
  status: string;
  customerName: string;
  customerVatNumber: string | null;
  customerEmail: string | null;
  jobNumber: string;
  purchaseOrderNumber: string | null;
  description: string | null;
  vatRate: number;
  subtotal: number;
  vatAmount: number;
  total: number;
  amountPaid: number;
  lines: { description: string; quantity: number; unit: string | null; unitPrice: number; amount: number; lineType: string }[];
}

export interface AccountingCustomer {
  id: string;
  name: string;
  contactPerson: string | null;
  email: string | null;
  billingEmail: string | null;
  phone: string | null;
  vatNumber: string | null;
  registrationNumber: string | null;
  address: string | null;
  billingAddress: string | null;
  paymentTermsDays: number | null;
}

export interface PaymentUpdate {
  invoiceNumber: string;
  amountPaid: number;
  paidAt: string | null;
}

export interface ExportFile {
  filename: string;
  contentType: string;
  body: string | Uint8Array;
}

export interface AccountingProvider {
  id: string;
  label: string;
  description: string;
  /** True when the provider pushes via API rather than producing a file. */
  live: boolean;
  exportInvoices(invoices: AccountingInvoice[]): Promise<ExportFile>;
  exportCustomers(customers: AccountingCustomer[]): Promise<ExportFile>;
  parsePaymentImport(fileText: string): PaymentUpdate[];
}
