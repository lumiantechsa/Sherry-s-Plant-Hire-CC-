import { beforeAll, describe, expect, it } from "vitest";
import { QueryBuilder, callRpc } from "./query";
import { getDb, type Actor } from "./engine";

const as = (id: string): Actor => ({ kind: "user", id });
const ahmed = as("a0000000-0000-4000-8000-000000000001");
const nadia = as("a0000000-0000-4000-8000-000000000002");
const sipho = as("a0000000-0000-4000-8000-000000000003");
const anon: Actor = { kind: "anon" };
const q = (a: Actor, t: string) => new QueryBuilder(a, t);
const one = async <T,>(a: Actor, t: string, col: string, val: string, sel = "id") => (await q(a, t).select(sel).eq(col, val).single()).data as T;

beforeAll(async () => {
  await getDb();
}, 60_000);

describe("row-level security on the built-in database", () => {
  it.each(["jobs", "invoices", "invoice_items", "customers", "equipment", "company_settings", "audit_logs", "equipment_rates", "job_equipment"])(
    "operator cannot read %s",
    async (table) => {
      const { data } = await q(sipho, table).select("*").limit(5);
      expect(data ?? []).toHaveLength(0);
    },
  );

  it("operator sees only own jobs through the rate-free view", async () => {
    const { data } = await q(sipho, "operator_jobs").select("*");
    const rows = data as { operator_name: string }[];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((j) => j.operator_name === "Sipho Ndlovu" && !("transport_charge" in j))).toBe(true);
  });

  it("operator sees only own job cards and cannot edit others or submitted ones", async () => {
    const mine = (await q(sipho, "job_cards").select("id")).data as unknown[];
    const all = (await q(nadia, "job_cards").select("id")).data as unknown[];
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.length).toBeLessThan(all.length);
    const thabo = await one<{ id: string }>(nadia, "job_cards", "card_number", "JC-2026-0016");
    expect(((await q(sipho, "job_cards").update({ finish_time: "23:00" }).eq("id", thabo.id).select()).data as unknown[]) ?? []).toHaveLength(0);
    const submitted = (await q(sipho, "job_cards").select("id").eq("status", "submitted").limit(1).single()).data as { id: string };
    const r = await q(sipho, "job_cards").update({ finish_time: "20:00" }).eq("id", submitted.id).select();
    expect(r.error || (r.data as unknown[]).length === 0).toBeTruthy();
    expect((await callRpc(sipho, "approve_job_card", { p_card_id: submitted.id })).error?.message).toMatch(/Only office staff/);
  });

  it("office cannot approve or force invoice status; approved lines are immutable", async () => {
    const draft = await one<{ id: string }>(nadia, "invoices", "status", "awaiting_approval");
    expect((await callRpc(nadia, "approve_invoice", { p_invoice_id: draft.id })).error?.message).toMatch(/Only management/);
    expect((await q(nadia, "invoices").update({ status: "paid" }).eq("id", draft.id)).error?.message).toMatch(/workflow actions/);
    const paid = await one<{ id: string }>(nadia, "invoices", "status", "paid");
    expect((await q(nadia, "invoice_items").update({ unit_price: 1 }).eq("invoice_id", paid.id)).error?.message).toMatch(/cannot be edited/);
  });

  it("nobody can promote themselves", async () => {
    expect((await q(nadia, "profiles").update({ role: "admin" }).eq("id", "a0000000-0000-4000-8000-000000000002")).error?.message).toMatch(/Only management/);
    expect((await q(sipho, "profiles").update({ role: "admin" }).eq("id", "a0000000-0000-4000-8000-000000000003")).error?.message).toMatch(/Only management/);
  });

  it("signed hours are locked and only management can override", async () => {
    const card = await one<{ id: string }>(nadia, "job_cards", "card_number", "JC-2026-0013");
    expect((await q(nadia, "job_cards").update({ start_time: "05:00" }).eq("id", card.id)).error?.message).toMatch(/locked/);
    expect((await callRpc(nadia, "override_job_card", { p_card_id: card.id, p_reason: "x" })).error?.message).toMatch(/Only management/);
    expect((await callRpc(ahmed, "override_job_card", { p_card_id: card.id, p_reason: "test" })).error).toBeNull();
  });

  it("anonymous visitors see nothing and internal functions are not callable", async () => {
    expect(((await q(anon, "customers").select("*")).data as unknown[]) ?? []).toHaveLength(0);
    expect((await callRpc(anon, "next_document_number", { p_kind: "job", p_prefix: "X" })).error?.message).toMatch(/permission denied/);
  });
});
