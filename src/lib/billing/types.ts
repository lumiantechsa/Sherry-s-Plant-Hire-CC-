export type RateType = "hourly" | "daily" | "weekly" | "fixed";
export type EntryType = "equipment" | "transport" | "labour" | "additional";
export type LineType = "equipment" | "labour" | "transport" | "additional" | "other";

export interface BillingEquipment {
  jobEquipmentId: string;
  equipmentId: string;
  name: string;
  assetNumber: string;
  rateType: RateType;
  rate: number;
  minimumHours: number;
}

export interface BillingEntry {
  id: string;
  entryType: EntryType;
  jobEquipmentId: string | null;
  equipmentId: string | null;
  description: string | null;
  meterStart: number | null;
  meterFinish: number | null;
  hours: number | null;
  quantity: number | null;
  loads: number | null;
  unit: string | null;
}

export interface BillingCard {
  id: string;
  cardNumber: string;
  workDate: string; // YYYY-MM-DD
  status: "open" | "submitted" | "approved";
  startTime: string | null;
  finishTime: string | null;
  breakMinutes: number;
  totalHours: number | null;
  hasCustomerSignature: boolean;
  hasOperatorSignature: boolean;
  entries: BillingEntry[];
}

export interface BillingJob {
  jobNumber: string;
  hireType: "wet" | "dry" | "transport";
  customerName: string | null;
  siteName: string | null;
  purchaseOrderNumber: string | null;
  transportCharge: number;
  transportDescription: string | null;
  labourCharge: number;
  labourDescription: string | null;
  otherCharges: number;
  otherChargesDescription: string | null;
}

export interface BillingDefaults {
  vatRate: number;
  labourRate: number;
  transportRate: number;
}

/** Office-entered rates for site extras (transport / labour / additional), keyed by entry id. */
export type ExtraRates = Record<string, number | undefined>;

export interface InvoiceLine {
  lineType: LineType;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  amount: number;
  equipmentId?: string | null;
  jobCardId?: string | null;
  sourceEntryIds?: string[];
}

export interface BillingResult {
  lines: InvoiceLine[];
  subtotal: number;
  vatRate: number;
  vatAmount: number;
  total: number;
  totalEquipmentHours: number;
  daysWorked: number;
  periodStart: string | null;
  periodEnd: string | null;
}

export interface CheckIssue {
  level: "error" | "warning";
  code: string;
  message: string;
  cardId?: string;
  entryId?: string;
}
