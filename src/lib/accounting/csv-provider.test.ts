import { describe, expect, it } from "vitest";
import { csvProvider } from "./csv-provider";
import { toCsv } from "@/lib/csv";

describe("csv accounting provider", () => {
  it("escapes formula injection and quotes", () => {
    expect(toCsv([["=SUM(A1)", 'He said "hi"', "a,b"]])).toBe(`'=SUM(A1),"He said ""hi""","a,b"\r\n`);
  });
  it("parses payment imports", () => {
    const rows = csvProvider.parsePaymentImport("Invoice Number,Amount Paid,Paid Date\r\nINV-01042,\"29,670.00\",2026-11-20\nINV-01043,0,\n");
    expect(rows).toEqual([
      { invoiceNumber: "INV-01042", amountPaid: 29670, paidAt: "2026-11-20" },
      { invoiceNumber: "INV-01043", amountPaid: 0, paidAt: null },
    ]);
  });
  it("rejects files without required columns", () => {
    expect(() => csvProvider.parsePaymentImport("foo,bar\n1,2")).toThrow(/required/);
  });
});
