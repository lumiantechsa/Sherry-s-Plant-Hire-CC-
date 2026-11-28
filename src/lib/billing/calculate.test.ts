import { describe, expect, it } from "vitest";
import { calculateInvoice, describeWork, entryHours, workedHours } from "./calculate";
import { checkJobForInvoicing } from "./checks";
import type { BillingCard, BillingEquipment, BillingJob } from "./types";

const job: BillingJob = {
  jobNumber: "SPH-2026-0004",
  hireType: "wet",
  customerName: "Highveld Build & Construct",
  siteName: "Edenvale Clinic Extension",
  purchaseOrderNumber: "HBC-PO-8812",
  transportCharge: 1850,
  transportDescription: "Mobilisation & demobilisation",
  labourCharge: 0,
  labourDescription: null,
  otherCharges: 0,
  otherChargesDescription: null,
};
const tlb: BillingEquipment = {
  jobEquipmentId: "je1",
  equipmentId: "eq1",
  name: "CAT 428F TLB",
  assetNumber: "SPH-TLB-01",
  rateType: "hourly",
  rate: 650,
  minimumHours: 4,
};
const defaults = { vatRate: 15, labourRate: 185, transportRate: 1850 };

function card(id: string, date: string, hours: number, extra: Partial<BillingCard> = {}): BillingCard {
  return {
    id,
    cardNumber: `JC-${id}`,
    workDate: date,
    status: "submitted",
    startTime: "07:00",
    finishTime: "16:00",
    breakMinutes: 30,
    totalHours: 8.5,
    hasCustomerSignature: true,
    hasOperatorSignature: true,
    entries: [
      { id: `${id}-e`, entryType: "equipment", jobEquipmentId: "je1", equipmentId: "eq1", description: "CAT 428F TLB", meterStart: 100, meterFinish: 100 + hours, hours: null, quantity: null, loads: null, unit: "hours" },
    ],
    ...extra,
  };
}

describe("hours", () => {
  it("calculates worked hours including overnight shifts", () => {
    expect(workedHours("07:00", "16:30", 30)).toBe(9);
    expect(workedHours("22:00", "06:00", 60)).toBe(7);
    expect(workedHours(null, "06:00", 0)).toBeNull();
  });
  it("prefers explicit hours, then meter, then card hours", () => {
    const base = { id: "x", entryType: "equipment" as const, jobEquipmentId: null, equipmentId: null, description: null, quantity: null, loads: null, unit: null };
    expect(entryHours({ ...base, hours: 6, meterStart: 1, meterFinish: 9 }, { totalHours: 8 })).toBe(6);
    expect(entryHours({ ...base, hours: null, meterStart: 1, meterFinish: 9.5 }, { totalHours: 8 })).toBe(8.5);
    expect(entryHours({ ...base, hours: null, meterStart: null, meterFinish: null }, { totalHours: 8 })).toBe(8);
  });
});

describe("calculateInvoice", () => {
  it("applies hourly rate with daily minimum and job transport", () => {
    const r = calculateInvoice({ job, equipment: [tlb], cards: [card("a", "2026-11-19", 8.6), card("b", "2026-11-20", 3.4)], defaults });
    const eq = r.lines[0];
    expect(eq.quantity).toBe(12.6); // 8.6 + max(3.4, 4)
    expect(eq.amount).toBe(8190);
    expect(eq.description).toContain("minimum 4 hrs/day applied");
    expect(r.lines[1]).toMatchObject({ lineType: "transport", amount: 1850 });
    expect(r.subtotal).toBe(10040);
    expect(r.vatAmount).toBe(1506);
    expect(r.total).toBe(11546);
    expect(r.totalEquipmentHours).toBe(12);
    expect(r.periodStart).toBe("2026-11-19");
    expect(r.periodEnd).toBe("2026-11-20");
  });

  it("bills daily and weekly rates by days / calendar weeks", () => {
    const daily = calculateInvoice({ job, equipment: [{ ...tlb, rateType: "daily", rate: 7200 }], cards: [card("a", "2026-11-01", 9), card("b", "2026-11-02", 7)], defaults });
    expect(daily.lines[0]).toMatchObject({ quantity: 2, unit: "days", amount: 14400 });
    const weekly = calculateInvoice({ job, equipment: [{ ...tlb, rateType: "weekly", rate: 14500 }], cards: [card("a", "2026-11-01", 9), card("b", "2026-11-09", 7)], defaults });
    expect(weekly.lines[0]).toMatchObject({ quantity: 2, unit: "weeks", amount: 29000 });
  });

  it("ignores open cards and groups site extras with office rates", () => {
    const withExtras = card("a", "2026-11-22", 7.5, {
      entries: [
        ...card("a", "2026-11-22", 7.5).entries,
        { id: "dump", entryType: "additional", jobEquipmentId: null, equipmentId: null, description: "Dump site fees (per load)", meterStart: null, meterFinish: null, hours: null, quantity: 6, loads: null, unit: "loads" },
        { id: "lab", entryType: "labour", jobEquipmentId: null, equipmentId: null, description: "General labourer", meterStart: null, meterFinish: null, hours: null, quantity: 7.5, loads: null, unit: "hours" },
      ],
    });
    const r = calculateInvoice({
      job: { ...job, transportCharge: 0 },
      equipment: [tlb],
      cards: [withExtras, card("b", "2026-11-23", 5, { status: "open" })],
      defaults,
      extraRates: { dump: 450 },
    });
    expect(r.daysWorked).toBe(1);
    expect(r.lines.find((l) => l.description.startsWith("Dump"))).toMatchObject({ quantity: 6, unitPrice: 450, amount: 2700 });
    expect(r.lines.find((l) => l.lineType === "labour")).toMatchObject({ quantity: 7.5, unitPrice: 185, amount: 1387.5 });
    expect(describeWork(job, [tlb], r)).toMatch(/^Hire of CAT 428F TLB with operator at Edenvale Clinic Extension for 7\.5 operating hours, including labour, site charges\.$/);
  });
});

describe("checkJobForInvoicing", () => {
  it("passes a clean job", () => {
    const issues = checkJobForInvoicing({ job, equipment: [tlb], cards: [card("a", "2026-11-19", 8.6)], defaults });
    expect(issues.filter((i) => i.level === "error")).toEqual([]);
  });
  it("flags missing signature, finish time, rates and strange hours", () => {
    const bad = card("a", "2026-11-19", 18, { finishTime: null, totalHours: null, hasCustomerSignature: false });
    bad.entries.push({ id: "x", entryType: "additional", jobEquipmentId: null, equipmentId: null, description: "Dump fees", meterStart: null, meterFinish: null, hours: null, quantity: 2, loads: null, unit: null });
    const codes = checkJobForInvoicing({ job: { ...job, purchaseOrderNumber: null }, equipment: [{ ...tlb, rate: 0 }], cards: [bad], defaults }).map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining(["no_finish", "no_customer_signature", "missing_rate", "extra_no_rate", "equipment_long", "no_po"]));
  });
  it("blocks when there are no cards", () => {
    expect(checkJobForInvoicing({ job, equipment: [tlb], cards: [], defaults }).some((i) => i.code === "no_cards")).toBe(true);
  });
});
