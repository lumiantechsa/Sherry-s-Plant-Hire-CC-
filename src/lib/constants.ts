import type { Database } from "@/types/database";

type Enums = Database["public"]["Enums"];
export type JobStatus = Enums["job_status"];
export type JobCardStatus = Enums["job_card_status"];
export type InvoiceStatus = Enums["invoice_status"];
export type EquipmentStatus = Enums["equipment_status"];
export type RateType = Enums["rate_type"];
export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "brand" | "dark";

export const JOB_STATUS: Record<JobStatus, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  scheduled: { label: "Scheduled", tone: "info" },
  active: { label: "Active", tone: "brand" },
  completed: { label: "Completed", tone: "warning" },
  awaiting_approval: { label: "Awaiting Approval", tone: "warning" },
  ready_to_invoice: { label: "Ready to Invoice", tone: "success" },
  invoiced: { label: "Invoiced", tone: "dark" },
  cancelled: { label: "Cancelled", tone: "danger" },
};
export const JOB_STATUSES = Object.keys(JOB_STATUS) as JobStatus[];

export const JOB_CARD_STATUS: Record<JobCardStatus, { label: string; tone: Tone }> = {
  open: { label: "In Progress", tone: "brand" },
  submitted: { label: "Submitted", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
};

export const INVOICE_STATUS: Record<InvoiceStatus, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  awaiting_approval: { label: "Awaiting Approval", tone: "warning" },
  approved: { label: "Approved", tone: "info" },
  sent: { label: "Sent", tone: "brand" },
  paid: { label: "Paid", tone: "success" },
  partially_paid: { label: "Partially Paid", tone: "warning" },
  overdue: { label: "Overdue", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};
export const INVOICE_STATUSES = Object.keys(INVOICE_STATUS) as InvoiceStatus[];

export const EQUIPMENT_STATUS: Record<EquipmentStatus, { label: string; tone: Tone }> = {
  available: { label: "Available", tone: "success" },
  reserved: { label: "Reserved", tone: "info" },
  hired_out: { label: "Hired Out", tone: "brand" },
  maintenance: { label: "Maintenance", tone: "warning" },
  out_of_service: { label: "Out of Service", tone: "danger" },
};
export const EQUIPMENT_STATUSES = Object.keys(EQUIPMENT_STATUS) as EquipmentStatus[];

export const RATE_TYPE: Record<RateType, { label: string; unit: string }> = {
  hourly: { label: "Hourly", unit: "hours" },
  daily: { label: "Daily", unit: "days" },
  weekly: { label: "Weekly", unit: "weeks" },
  fixed: { label: "Fixed price", unit: "item" },
};
export const RATE_TYPES = Object.keys(RATE_TYPE) as RateType[];

export const HIRE_TYPES = {
  wet: "Wet hire (with operator)",
  dry: "Dry hire (machine only)",
  transport: "Transport / cartage",
} as const;
export type HireType = keyof typeof HIRE_TYPES;

export const EQUIPMENT_TYPES = [
  "TLB",
  "Excavator",
  "Tipper Truck",
  "Front End Loader",
  "Skid Steer",
  "Roller",
  "Grader",
  "Water Truck",
  "Lowbed",
  "Dozer",
  "Compactor",
  "Other",
] as const;

export const OPERATOR_TYPES = {
  operator: "Plant operator",
  driver: "Driver",
  operator_driver: "Operator & driver",
} as const;

export const PHOTO_CATEGORIES = {
  delivery: "Delivery",
  equipment: "Equipment",
  site: "Site",
  document: "Document",
  other: "Other",
} as const;

export const ROLE_LABEL = {
  admin: "Management / Admin",
  office: "Operations / Office",
  operator: "Operator / Driver",
} as const;
