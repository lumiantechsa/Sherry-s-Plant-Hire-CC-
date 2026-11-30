import fs from "node:fs";
import path from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { hashPassword } from "./password";

/**
 * Embedded PostgreSQL (PGlite) running inside the app process.
 * On first use it loads the schema, business rules and demo data, so the
 * system needs no external database. Data resets when the server restarts.
 */
export const DEMO_PASSWORD = "SherryDemo2026!";
/** Quick-access login: username "Test", password "Test". */
const TEST_LOGIN = "Test";
const SEED_PLACEHOLDER = ["", "seed", ""].join("$");
const TIMEZONE = (process.env.NEXT_PUBLIC_APP_TIMEZONE ?? "Africa/Johannesburg").replace(/[^A-Za-z_/+-]/g, "");

const g = globalThis as unknown as { __sphDb?: Promise<PGlite> };

function sqlDir() {
  const dir = path.join(process.cwd(), "db");
  if (!fs.existsSync(path.join(dir, "bootstrap.sql"))) throw new Error(`Database SQL files not found in ${dir}`);
  return dir;
}

async function init(): Promise<PGlite> {
  const started = Date.now();
  const db = new PGlite();
  await db.waitReady;
  await db.exec(`set timezone to '${TIMEZONE}'`);
  const dir = sqlDir();
  await db.exec(fs.readFileSync(path.join(dir, "bootstrap.sql"), "utf8"));
  const migrations = fs.readdirSync(path.join(dir, "migrations")).filter((f) => f.endsWith(".sql")).sort();
  for (const f of migrations) {
    try {
      await db.exec(fs.readFileSync(path.join(dir, "migrations", f), "utf8"));
    } catch (e) {
      throw new Error(`Migration ${f} failed: ${(e as Error).message}`);
    }
  }
  const withDemo = process.env.SPH_SKIP_DEMO_DATA !== "1";
  if (withDemo) {
    await db.exec(fs.readFileSync(path.join(dir, "seed.sql"), "utf8"));
    await db.query("update auth.users set encrypted_password = $1 where email = 'test'", [hashPassword(TEST_LOGIN)]);
    // Test / Test is the only login. The other demo people exist as records (names on jobs,
    // job cards and history) but cannot sign in — unless SPH_DEMO_ROLE_LOGINS=1 (used by the
    // automated role tests).
    const roleLogins = process.env.SPH_DEMO_ROLE_LOGINS === "1";
    await db.query("update auth.users set encrypted_password = $1 where encrypted_password = $2", [roleLogins ? hashPassword(DEMO_PASSWORD) : null, SEED_PLACEHOLDER]);
  }
  await db.exec(`select set_config('request.jwt.claims', '', false); set timezone to '${TIMEZONE}'`);
  console.info(`[db] embedded database ready in ${Date.now() - started} ms (${migrations.length} migrations${withDemo ? " + demo data" : ""})`);
  return db;
}

export function getDb(): Promise<PGlite> {
  if (!g.__sphDb) {
    g.__sphDb = init().catch((e) => {
      g.__sphDb = undefined;
      throw e;
    });
  }
  return g.__sphDb;
}

export type Actor = { kind: "user"; id: string } | { kind: "anon" } | { kind: "service" };

/** Runs work in one transaction as the given actor so row-level security applies. */
export async function runAs<T>(actor: Actor, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    if (actor.kind !== "service") {
      const claims = actor.kind === "user" ? { sub: actor.id, role: "authenticated" } : { role: "anon" };
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
      await tx.exec(actor.kind === "user" ? "set local role authenticated" : "set local role anon");
    }
    return fn(tx);
  });
}
