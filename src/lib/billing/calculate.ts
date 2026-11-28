import type {
  BillingCard,
  BillingDefaults,
  BillingEntry,
  BillingEquipment,
  BillingJob,
  BillingResult,
  ExtraRates,
  InvoiceLine,
} from "./types";

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const fmtRand = (n: number) =>
  `R${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtQty = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const plural = (n: number, word: string) => `${fmtQty(n)} ${word}${n === 1 ? "" : "s"}`;

/** Hours to bill for an equipment entry: explicit hours → meter difference → card worked hours. */
export function entryHours(entry: BillingEntry, card: Pick<BillingCard, "totalHours">): number {
  if (entry.hours != null && Number.isFinite(entry.hours)) return Math.max(0, entry.hours);
  if (entry.meterStart != null && entry.meterFinish != null) return Math.max(0, round2(entry.meterFinish - entry.meterStart));
  return Math.max(0, card.totalHours ?? 0);
}

/** Worked hours from start/finish/break (handles shifts past midnight). */
export function workedHours(start: string | null, finish: string | null, breakMinutes = 0): number | null {
  if (!start || !finish) return null;
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };
  let mins = toMin(finish) - toMin(start);
  if (mins < 0) mins += 1440;
  return round2(Math.max(0, mins - (breakMinutes || 0)) / 60);
}

function calendarDays(start: string, end: string) {
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
}

export function resolveExtraRate(entry: BillingEntry, defaults: BillingDefaults, rates: ExtraRates): number {
  const explicit = rates[entry.id];
  if (explicit != null && Number.isFinite(explicit)) return explicit;
  if (entry.entryType === "labour") return defaults.labourRate;
  if (entry.entryType === "transport") return defaults.transportRate;
  return 0;
}

export function extraQuantity(entry: BillingEntry): number {
  if (entry.entryType === "labour") return entry.quantity ?? entry.hours ?? 0;
  return entry.quantity ?? entry.loads ?? 1;
}

/**
 * Turns approved/submitted job-card data into invoice lines.
 * Pure function: identical results for the preview screen and for the saved draft.
 */
export function calculateInvoice(input: {
  job: BillingJob;
  equipment: BillingEquipment[];
  cards: BillingCard[];
  defaults: BillingDefaults;
  extraRates?: ExtraRates;
}): BillingResult {
  const { job, equipment, defaults } = input;
  const extraRates = input.extraRates ?? {};
  const cards = input.cards.filter((c) => c.status !== "open").sort((a, b) => a.workDate.localeCompare(b.workDate));
  const lines: InvoiceLine[] = [];
  const withOperator = job.hireType === "wet" ? " with operator" : "";
  let totalEquipmentHours = 0;

  for (const eq of equipment) {
    const uses = cards
      .map((card) => ({
        card,
        entry: card.entries.find(
          (e) => e.entryType === "equipment" && (e.jobEquipmentId === eq.jobEquipmentId || (!e.jobEquipmentId && e.equipmentId === eq.equipmentId)),
        ),
      }))
      .filter((u): u is { card: BillingCard; entry: BillingEntry } => Boolean(u.entry));
    if (uses.length === 0) continue;

    const days = uses.length;
    const actualHours = round2(uses.reduce((s, u) => s + entryHours(u.entry, u.card), 0));
    const billableHours = round2(uses.reduce((s, u) => s + Math.max(entryHours(u.entry, u.card), eq.minimumHours || 0), 0));
    const loads = uses.reduce((s, u) => s + (u.entry.loads ?? 0), 0);
    totalEquipmentHours += actualHours;
    const label = `${eq.name} (${eq.assetNumber})${withOperator}`;
    const loadsText = loads > 0 ? `, ${plural(loads, "load")}` : "";

    let quantity: number;
    let unit: string;
    let description: string;
    switch (eq.rateType) {
      case "hourly": {
        quantity = billableHours;
        unit = "hours";
        const minNote =
          billableHours > actualHours ? ` (${fmtQty(actualHours)} worked, minimum ${fmtQty(eq.minimumHours)} hrs/day applied)` : "";
        description = `${label} — ${plural(days, "day")}, ${fmtQty(billableHours)} operating hours${minNote}${loadsText} @ ${fmtRand(eq.rate)}/hr`;
        break;
      }
      case "daily": {
        quantity = days;
        unit = "days";
        description = `${label} — ${plural(days, "day")} (${fmtQty(actualHours)} hrs)${loadsText} @ ${fmtRand(eq.rate)}/day`;
        break;
      }
      case "weekly": {
        const span = calendarDays(uses[0].card.workDate, uses[uses.length - 1].card.workDate);
        quantity = Math.max(1, Math.ceil(span / 7));
        unit = "weeks";
        description = `${label} — ${plural(quantity, "week")} (${span} calendar days)${loadsText} @ ${fmtRand(eq.rate)}/week`;
        break;
      }
      default: {
        quantity = 1;
        unit = "item";
        description = `${label} — fixed price${loadsText}`;
      }
    }
    lines.push({
      lineType: "equipment",
      description,
      quantity: round2(quantity),
      unit,
      unitPrice: round2(eq.rate),
      amount: round2(quantity * eq.rate),
      equipmentId: eq.equipmentId,
      sourceEntryIds: uses.map((u) => u.entry.id),
    });
  }

  // Job-level agreed charges (once per job)
  if (job.transportCharge > 0) {
    lines.push(fixedLine("transport", job.transportDescription || "Transport — delivery & collection", job.transportCharge));
  }
  if (job.labourCharge > 0) {
    lines.push(fixedLine("labour", job.labourDescription || "Labour", job.labourCharge));
  }
  if (job.otherCharges > 0) {
    lines.push(fixedLine("additional", job.otherChargesDescription || "Additional charges", job.otherCharges));
  }

  // Site extras captured on job cards, grouped by type + description + rate
  const groups = new Map<string, InvoiceLine>();
  for (const card of cards) {
    for (const entry of card.entries) {
      if (entry.entryType === "equipment") continue;
      const rate = round2(resolveExtraRate(entry, defaults, extraRates));
      const qty = extraQuantity(entry);
      if (qty <= 0) continue;
      const desc = (entry.description?.trim() || defaultExtraDescription(entry.entryType)).replace(/\s+/g, " ");
      const key = `${entry.entryType}|${desc.toLowerCase()}|${rate}`;
      const unit = entry.unit || (entry.entryType === "labour" ? "hours" : entry.entryType === "transport" ? "loads" : "item");
      const existing = groups.get(key);
      if (existing) {
        existing.quantity = round2(existing.quantity + qty);
        existing.amount = round2(existing.quantity * existing.unitPrice);
        existing.sourceEntryIds!.push(entry.id);
      } else {
        groups.set(key, {
          lineType: entry.entryType === "labour" ? "labour" : entry.entryType === "transport" ? "transport" : "additional",
          description: desc,
          quantity: round2(qty),
          unit,
          unitPrice: rate,
          amount: round2(qty * rate),
          sourceEntryIds: [entry.id],
        });
      }
    }
  }
  lines.push(...groups.values());

  const subtotal = round2(lines.reduce((s, l) => s + l.amount, 0));
  const vatAmount = round2((subtotal * defaults.vatRate) / 100);
  return {
    lines,
    subtotal,
    vatRate: defaults.vatRate,
    vatAmount,
    total: round2(subtotal + vatAmount),
    totalEquipmentHours: round2(totalEquipmentHours),
    daysWorked: cards.length,
    periodStart: cards[0]?.workDate ?? null,
    periodEnd: cards[cards.length - 1]?.workDate ?? null,
  };
}

function fixedLine(lineType: InvoiceLine["lineType"], description: string, amount: number): InvoiceLine {
  return { lineType, description, quantity: 1, unit: "item", unitPrice: round2(amount), amount: round2(amount) };
}

function defaultExtraDescription(type: BillingEntry["entryType"]) {
  if (type === "labour") return "Additional labour";
  if (type === "transport") return "Additional transport";
  return "Additional charge";
}

/** Deterministic plain-English invoice description (used when AI is unavailable). */
export function describeWork(job: BillingJob, equipment: BillingEquipment[], result: BillingResult) {
  const machines = equipment.map((e) => e.name).join(" and ");
  const where = job.siteName ? ` at ${job.siteName}` : "";
  const op = job.hireType === "wet" ? " with operator" : job.hireType === "dry" ? " (dry hire)" : "";
  const extras: string[] = [];
  if (result.lines.some((l) => l.lineType === "transport")) extras.push("transport");
  if (result.lines.some((l) => l.lineType === "labour")) extras.push("labour");
  if (result.lines.some((l) => l.lineType === "additional")) extras.push("site charges");
  const hours = result.totalEquipmentHours > 0 ? ` for ${fmtQty(result.totalEquipmentHours)} operating hours` : "";
  const days = result.daysWorked > 1 ? ` over ${result.daysWorked} days` : "";
  return `Hire of ${machines}${op}${where}${hours}${days}${extras.length ? `, including ${extras.join(", ")}` : ""}.`;
}
