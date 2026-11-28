import { Badge } from "@/components/ui/badge";
import {
  EQUIPMENT_STATUS,
  INVOICE_STATUS,
  JOB_CARD_STATUS,
  JOB_STATUS,
  type EquipmentStatus,
  type InvoiceStatus,
  type JobCardStatus,
  type JobStatus,
} from "@/lib/constants";

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const s = JOB_STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
export function JobCardStatusBadge({ status, locked }: { status: JobCardStatus; locked?: boolean }) {
  const s = JOB_CARD_STATUS[status];
  return (
    <Badge tone={s.tone}>
      {s.label}
      {locked && status === "open" ? " · Signed" : ""}
    </Badge>
  );
}
export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  const s = INVOICE_STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
export function EquipmentStatusBadge({ status }: { status: EquipmentStatus }) {
  const s = EQUIPMENT_STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
