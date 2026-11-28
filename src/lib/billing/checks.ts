import { entryHours, resolveExtraRate, workedHours } from "./calculate";
import type { BillingCard, BillingDefaults, BillingEquipment, BillingJob, CheckIssue, ExtraRates } from "./types";

const MAX_NORMAL_HOURS = 14;

/**
 * Missing-information and sanity checks run before a job is approved for
 * invoicing. Errors block invoicing; warnings need a conscious decision.
 */
export function checkJobForInvoicing(input: {
  job: BillingJob;
  equipment: BillingEquipment[];
  cards: BillingCard[];
  defaults: BillingDefaults;
  extraRates?: ExtraRates;
}): CheckIssue[] {
  const { job, equipment, cards, defaults } = input;
  const rates = input.extraRates ?? {};
  const issues: CheckIssue[] = [];
  const add = (i: CheckIssue) => issues.push(i);

  if (!job.customerName) add({ level: "error", code: "no_customer", message: "No customer is linked to this job." });
  if (equipment.length === 0) add({ level: "error", code: "no_equipment", message: "No equipment is assigned to this job." });
  if (cards.length === 0) add({ level: "error", code: "no_cards", message: "No job cards have been captured for this job." });
  if (!job.purchaseOrderNumber) add({ level: "warning", code: "no_po", message: "No purchase order number on the job." });

  for (const eq of equipment) {
    if (!(eq.rate > 0)) add({ level: "error", code: "missing_rate", message: `No ${eq.rateType} rate set for ${eq.name} (${eq.assetNumber}).` });
  }

  for (const card of cards) {
    const ref = `${card.cardNumber} (${card.workDate})`;
    if (card.status === "open") add({ level: "error", code: "card_open", message: `Job card ${ref} has not been submitted yet.`, cardId: card.id });
    if (!card.startTime) add({ level: "error", code: "no_start", message: `Job card ${ref} has no start time.`, cardId: card.id });
    if (!card.finishTime) add({ level: "error", code: "no_finish", message: `Job card ${ref} has no finish time.`, cardId: card.id });
    if (!card.hasCustomerSignature) add({ level: "warning", code: "no_customer_signature", message: `Job card ${ref} has no customer signature.`, cardId: card.id });
    if (!card.hasOperatorSignature) add({ level: "warning", code: "no_operator_signature", message: `Job card ${ref} has no operator signature.`, cardId: card.id });

    const worked = card.totalHours ?? workedHours(card.startTime, card.finishTime, card.breakMinutes);
    if (worked != null) {
      if (worked > MAX_NORMAL_HOURS) add({ level: "warning", code: "long_day", message: `Job card ${ref}: ${worked} hours worked is unusually long.`, cardId: card.id });
      if (worked > 0 && worked < 1) add({ level: "warning", code: "short_day", message: `Job card ${ref}: only ${worked} hours worked.`, cardId: card.id });
      if (worked === 0) add({ level: "warning", code: "zero_hours", message: `Job card ${ref}: zero hours worked.`, cardId: card.id });
    }
    if (card.breakMinutes > 120) add({ level: "warning", code: "long_break", message: `Job card ${ref}: ${card.breakMinutes} minute break recorded.`, cardId: card.id });

    const equipmentEntries = card.entries.filter((e) => e.entryType === "equipment");
    if (equipment.length > 0 && equipmentEntries.length === 0) {
      add({ level: "error", code: "card_no_equipment", message: `Job card ${ref} has no equipment hours recorded.`, cardId: card.id });
    }
    for (const entry of card.entries) {
      const name = entry.description ?? "Entry";
      if (entry.entryType === "equipment") {
        if (entry.meterStart != null && entry.meterFinish != null && entry.meterFinish < entry.meterStart) {
          add({ level: "error", code: "meter_backwards", message: `${ref}: ${name} meter finish is lower than meter start.`, cardId: card.id, entryId: entry.id });
        }
        const hrs = entryHours(entry, card);
        if (hrs === 0) add({ level: "warning", code: "equipment_zero", message: `${ref}: no hours recorded for ${name}.`, cardId: card.id, entryId: entry.id });
        if (hrs > MAX_NORMAL_HOURS) add({ level: "warning", code: "equipment_long", message: `${ref}: ${hrs} machine hours on ${name} is unusually high.`, cardId: card.id, entryId: entry.id });
        if (entry.meterStart != null && entry.meterFinish != null && worked != null) {
          const meter = entry.meterFinish - entry.meterStart;
          if (Math.abs(meter - worked) > 1.5) {
            add({
              level: "warning",
              code: "meter_mismatch",
              message: `${ref}: ${name} meter shows ${meter.toFixed(1)} hrs but ${worked} hrs were worked.`,
              cardId: card.id,
              entryId: entry.id,
            });
          }
        }
      } else if (!(resolveExtraRate(entry, defaults, rates) > 0)) {
        add({ level: "error", code: "extra_no_rate", message: `${ref}: enter a rate for “${name}”.`, cardId: card.id, entryId: entry.id });
      }
    }
  }
  return issues;
}
