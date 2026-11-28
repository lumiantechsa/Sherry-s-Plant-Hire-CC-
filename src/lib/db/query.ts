import type { Transaction } from "@electric-sql/pglite";
import { runAs, type Actor, getDb } from "./engine";

/**
 * A small query builder over the embedded database that implements the
 * subset of the PostgREST-style API used by this app:
 *   from(t).select("a, b, rel(c), alias:rel!fk(*), rel!inner(x)", { count, head })
 *   .eq/.neq/.gt/.gte/.lt/.lte/.like/.ilike/.is/.in/.not/.or
 *   .order/.limit/.range/.single/.maybeSingle
 *   insert/update/upsert/delete (+ .select())
 *   rpc(fn, args)
 * Every request runs in its own transaction as the signed-in user, so the
 * database's row-level security policies are enforced.
 */

export interface DbError {
  message: string;
  code: string;
  details?: string | null;
  hint?: string | null;
}
export interface DbResult<T = unknown> {
  data: T | null;
  error: DbError | null;
  count?: number | null;
}

// ---------------------------------------------------------------------------
// Schema metadata (cached)
// ---------------------------------------------------------------------------
interface Fk { name: string; table: string; column: string; ftable: string; fcolumn: string }
interface Meta {
  fks: Fk[];
  columns: Map<string, Map<string, string>>; // table -> column -> type
  procs: Map<string, { argNames: string[]; argTypes: string[]; returnsSet: boolean; returnType: string }>;
}
const g = globalThis as unknown as { __sphMeta?: Promise<Meta> };

async function meta(): Promise<Meta> {
  g.__sphMeta ??= (async () => {
    const db = await getDb();
    const fks = await db.query<Fk>(`
      select c.conname as name, cl.relname as table, a.attname as column, fcl.relname as ftable, fa.attname as fcolumn
      from pg_constraint c
      join pg_class cl on cl.oid = c.conrelid
      join pg_class fcl on fcl.oid = c.confrelid
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      join pg_attribute fa on fa.attrelid = c.confrelid and fa.attnum = c.confkey[1]
      where c.contype = 'f' and cl.relnamespace = 'public'::regnamespace`);
    const cols = await db.query<{ table: string; column: string; type: string }>(`
      select c.relname as table, a.attname as column, format_type(a.atttypid, a.atttypmod) as type
      from pg_attribute a join pg_class c on c.oid = a.attrelid
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v') and a.attnum > 0 and not a.attisdropped`);
    const procs = await db.query<{ name: string; arg_names: string[] | null; arg_types: string[]; returns_set: boolean; return_type: string }>(`
      select p.proname as name, p.proargnames as arg_names,
             array(select format_type(t, null) from unnest(p.proargtypes) t) as arg_types,
             p.proretset as returns_set, format_type(p.prorettype, null) as return_type
      from pg_proc p where p.pronamespace = 'public'::regnamespace`);
    const columns = new Map<string, Map<string, string>>();
    for (const c of cols.rows) {
      if (!columns.has(c.table)) columns.set(c.table, new Map());
      columns.get(c.table)!.set(c.column, c.type);
    }
    return {
      fks: fks.rows,
      columns,
      procs: new Map(procs.rows.map((p) => [p.name, { argNames: p.arg_names ?? [], argTypes: p.arg_types, returnsSet: p.returns_set, returnType: p.return_type }])),
    };
  })().catch((e) => {
    g.__sphMeta = undefined;
    throw e;
  });
  return g.__sphMeta;
}

/** Encodes a JS array as a Postgres array literal (PGlite does not serialise arrays itself). */
export function pgArray(values: readonly unknown[]): string {
  return `{${values
    .map((v) => (v === null || v === undefined ? "NULL" : `"${String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`))
    .join(",")}}`;
}

const ident = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw new Error(`Invalid identifier: ${s}`);
  return `"${s}"`;
};

// ---------------------------------------------------------------------------
// Select string parsing
// ---------------------------------------------------------------------------
interface SelectNode {
  star: boolean;
  columns: { name: string; alias: string }[];
  embeds: Embed[];
}
interface Embed {
  alias: string;
  table: string;
  hint: string | null;
  inner: boolean;
  select: SelectNode;
}

function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

function parseSelect(raw: string): SelectNode {
  const s = raw.replace(/\s+/g, "");
  const node: SelectNode = { star: false, columns: [], embeds: [] };
  for (const item of splitTop(s || "*")) {
    if (item === "*") {
      node.star = true;
      continue;
    }
    const m = item.match(/^(?:([a-z_][a-z0-9_]*):)?([a-z_][a-z0-9_]*)((?:![a-z_][a-z0-9_]*)*)(?:\((.*)\))?$/i);
    if (!m) throw new Error(`Unsupported select item: ${item}`);
    const [, alias, name, bang, inner] = m;
    if (inner === undefined) {
      node.columns.push({ name, alias: alias ?? name });
      continue;
    }
    const flags = bang.split("!").filter(Boolean);
    node.embeds.push({
      alias: alias ?? name,
      table: name,
      inner: flags.includes("inner"),
      hint: flags.find((f) => f !== "inner") ?? null,
      select: parseSelect(inner),
    });
  }
  return node;
}

// ---------------------------------------------------------------------------
// SQL building
// ---------------------------------------------------------------------------
type Filter =
  | { kind: "op"; path: string; op: string; value: unknown; negate?: boolean }
  | { kind: "or"; expr: string; path?: string };

class Params {
  values: unknown[] = [];
  add(v: unknown, type?: string) {
    this.values.push(v);
    return type ? `$${this.values.length}::${type}` : `$${this.values.length}`;
  }
}

function columnRef(m: Meta, table: string, alias: string, col: string): { sql: string; type?: string } {
  const json = col.match(/^([a-z_][a-z0-9_]*)(->>?)([a-z_][a-z0-9_]*)$/i);
  if (json) return { sql: `${alias}.${ident(json[1])}${json[2]}'${json[3]}'` };
  return { sql: `${alias}.${ident(col)}`, type: m.columns.get(table)?.get(col) };
}

function opSql(m: Meta, p: Params, table: string, alias: string, path: string, op: string, value: unknown): string {
  const ref = columnRef(m, table, alias, path);
  const t = ref.type;
  switch (op) {
    case "eq": return `${ref.sql} = ${p.add(value, t)}`;
    case "neq": return `${ref.sql} <> ${p.add(value, t)}`;
    case "gt": return `${ref.sql} > ${p.add(value, t)}`;
    case "gte": return `${ref.sql} >= ${p.add(value, t)}`;
    case "lt": return `${ref.sql} < ${p.add(value, t)}`;
    case "lte": return `${ref.sql} <= ${p.add(value, t)}`;
    case "like": return `${ref.sql}::text like ${p.add(String(value))}`;
    case "ilike": return `${ref.sql}::text ilike ${p.add(String(value))}`;
    case "is": {
      const v = value === null || value === "null" ? "null" : value === true || value === "true" ? "true" : value === false || value === "false" ? "false" : null;
      if (!v) throw new Error(`Invalid is value: ${String(value)}`);
      return `${ref.sql} is ${v}`;
    }
    case "in": {
      const arr = Array.isArray(value) ? value : [];
      if (!arr.length) return "false";
      return `${ref.sql} = any(${p.add(pgArray(arr), t ? `${t}[]` : "text[]")})`;
    }
    default:
      throw new Error(`Unsupported filter operator: ${op}`);
  }
}

/** Parses "a.eq.1,b.ilike.%x%,and(c.in.(1,2),d.is.null)" */
function orSql(m: Meta, p: Params, table: string, alias: string, expr: string, joiner: "or" | "and" = "or"): string {
  const parts = splitTop(expr).map((part) => {
    const group = part.match(/^(and|or)\((.*)\)$/i);
    if (group) return `(${orSql(m, p, table, alias, group[2], group[1].toLowerCase() as "or" | "and")})`;
    const first = part.indexOf(".");
    const second = part.indexOf(".", first + 1);
    if (first < 0 || second < 0) throw new Error(`Invalid filter: ${part}`);
    const col = part.slice(0, first);
    let op = part.slice(first + 1, second);
    let raw = part.slice(second + 1);
    let negate = false;
    if (op === "not") {
      negate = true;
      const third = raw.indexOf(".");
      op = raw.slice(0, third);
      raw = raw.slice(third + 1);
    }
    let value: unknown = raw;
    if (op === "in") value = raw.replace(/^\(|\)$/g, "").split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
    const sql = opSql(m, p, table, alias, col, op, value);
    return negate ? `not (${sql})` : sql;
  });
  return parts.join(` ${joiner} `) || "true";
}

function filterSql(m: Meta, p: Params, table: string, alias: string, filters: Filter[]): string[] {
  return filters.map((f) => {
    if (f.kind === "or") return `(${orSql(m, p, table, alias, f.expr)})`;
    const sql = opSql(m, p, table, alias, f.path, f.op, f.value);
    return f.negate ? `not (${sql})` : sql;
  });
}

function resolveRelation(m: Meta, parent: string, e: Embed) {
  let candidates = m.fks.filter((fk) => (fk.table === parent && fk.ftable === e.table) || (fk.table === e.table && fk.ftable === parent));
  if (e.hint) candidates = candidates.filter((fk) => fk.name === e.hint);
  if (candidates.length !== 1) throw new Error(`Could not resolve relationship ${parent} -> ${e.table}${e.hint ? `!${e.hint}` : ""} (${candidates.length} candidates)`);
  const fk = candidates[0];
  // Self-references are not used in this schema.
  return fk.table === parent ? { many: false, fk } : { many: true, fk };
}

let aliasCounter = 0;
function nodeJson(m: Meta, p: Params, table: string, alias: string, node: SelectNode, embedFilters: Map<string, Filter[]>, depth = 0): string {
  const parts: string[] = [];
  if (node.star) parts.push(`to_jsonb(${alias})`);
  if (node.columns.length) {
    parts.push(`jsonb_build_object(${node.columns.map((c) => `'${c.alias}', ${columnRef(m, table, alias, c.name).sql}`).join(", ")})`);
  }
  for (const e of node.embeds) {
    parts.push(`jsonb_build_object('${e.alias}', ${embedSql(m, p, table, alias, e, embedFilters, depth)})`);
  }
  return parts.length ? parts.join(" || ") : "'{}'::jsonb";
}

function embedSql(m: Meta, p: Params, parentTable: string, parentAlias: string, e: Embed, embedFilters: Map<string, Filter[]>, depth: number): string {
  const { many, fk } = resolveRelation(m, parentTable, e);
  const a = `e${depth}_${aliasCounter++}`;
  const join = many ? `${a}.${ident(fk.column)} = ${parentAlias}.${ident(fk.fcolumn)}` : `${a}.${ident(fk.fcolumn)} = ${parentAlias}.${ident(fk.column)}`;
  const where = [join, ...filterSql(m, p, e.table, a, embedFilters.get(e.alias) ?? embedFilters.get(e.table) ?? [])];
  const json = nodeJson(m, p, e.table, a, e.select, new Map(), depth + 1);
  return many
    ? `(select coalesce(jsonb_agg(${json}), '[]'::jsonb) from public.${ident(e.table)} ${a} where ${where.join(" and ")})`
    : `(select ${json} from public.${ident(e.table)} ${a} where ${where.join(" and ")} limit 1)`;
}

function innerExists(m: Meta, p: Params, table: string, alias: string, node: SelectNode, embedFilters: Map<string, Filter[]>): string[] {
  return node.embeds
    .filter((e) => e.inner)
    .map((e) => {
      const { many, fk } = resolveRelation(m, table, e);
      const a = `i_${aliasCounter++}`;
      const join = many ? `${a}.${ident(fk.column)} = ${alias}.${ident(fk.fcolumn)}` : `${a}.${ident(fk.fcolumn)} = ${alias}.${ident(fk.column)}`;
      const where = [join, ...filterSql(m, p, e.table, a, embedFilters.get(e.alias) ?? embedFilters.get(e.table) ?? [])];
      return `exists (select 1 from public.${ident(e.table)} ${a} where ${where.join(" and ")})`;
    });
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------
export function toDbError(e: unknown): DbError {
  const err = e as { message?: string; code?: string; detail?: string; hint?: string };
  return { message: err?.message ?? String(e), code: err?.code ?? "500", details: err?.detail ?? null, hint: err?.hint ?? null };
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------
type Mode = "select" | "insert" | "update" | "upsert" | "delete";

export class QueryBuilder<T = unknown> implements PromiseLike<DbResult<T>> {
  private mode: Mode = "select";
  private selectStr: string | null = null;
  private returning = false;
  private filters: Filter[] = [];
  private orders: { col: string; asc: boolean; nullsFirst?: boolean }[] = [];
  private lim: number | null = null;
  private off: number | null = null;
  private countMode: "exact" | null = null;
  private head = false;
  private one: "single" | "maybe" | null = null;
  private values: Record<string, unknown>[] = [];
  private conflict: string | null = null;

  constructor(public actor: Actor, private table: string) {
    ident(table);
  }

  select(cols = "*", opts?: { count?: "exact" | "planned" | "estimated"; head?: boolean }) {
    if (this.mode === "select") {
      this.selectStr = cols;
      if (opts?.count) this.countMode = "exact";
      this.head = Boolean(opts?.head);
    } else {
      this.returning = true;
      this.selectStr = cols;
    }
    return this;
  }
  insert(values: Record<string, unknown> | Record<string, unknown>[]) {
    this.mode = "insert";
    this.values = Array.isArray(values) ? values : [values];
    return this;
  }
  upsert(values: Record<string, unknown> | Record<string, unknown>[], opts?: { onConflict?: string }) {
    this.mode = "upsert";
    this.values = Array.isArray(values) ? values : [values];
    this.conflict = opts?.onConflict ?? null;
    return this;
  }
  update(values: Record<string, unknown>) {
    this.mode = "update";
    this.values = [values];
    return this;
  }
  delete() {
    this.mode = "delete";
    return this;
  }

  private add(path: string, op: string, value: unknown, negate = false) {
    this.filters.push({ kind: "op", path, op, value, negate });
    return this;
  }
  eq(c: string, v: unknown) { return this.add(c, "eq", v); }
  neq(c: string, v: unknown) { return this.add(c, "neq", v); }
  gt(c: string, v: unknown) { return this.add(c, "gt", v); }
  gte(c: string, v: unknown) { return this.add(c, "gte", v); }
  lt(c: string, v: unknown) { return this.add(c, "lt", v); }
  lte(c: string, v: unknown) { return this.add(c, "lte", v); }
  like(c: string, v: string) { return this.add(c, "like", v); }
  ilike(c: string, v: string) { return this.add(c, "ilike", v); }
  is(c: string, v: null | boolean) { return this.add(c, "is", v); }
  in(c: string, v: readonly unknown[]) { return this.add(c, "in", [...v]); }
  not(c: string, op: string, v: unknown) { return this.add(c, op, v, true); }
  or(expr: string) {
    this.filters.push({ kind: "or", expr });
    return this;
  }
  order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.orders.push({ col, asc: opts?.ascending !== false, nullsFirst: opts?.nullsFirst });
    return this;
  }
  limit(n: number) {
    this.lim = n;
    return this;
  }
  range(from: number, to: number) {
    this.off = from;
    this.lim = to - from + 1;
    return this;
  }
  single() {
    this.one = "single";
    return this;
  }
  maybeSingle() {
    this.one = "maybe";
    return this;
  }

  then<R1 = DbResult<T>, R2 = never>(onFulfilled?: ((v: DbResult<T>) => R1 | PromiseLike<R1>) | null, onRejected?: ((r: unknown) => R2 | PromiseLike<R2>) | null): PromiseLike<R1 | R2> {
    return this.execute().then(onFulfilled, onRejected);
  }

  private async execute(): Promise<DbResult<T>> {
    try {
      const m = await meta();
      const rows = await runAs(this.actor, (tx) => this.run(tx, m));
      return this.shape(rows.rows, rows.count);
    } catch (e) {
      const de = toDbError(e);
      if (!["P0001", "42501", "23505", "23503", "23514"].includes(de.code)) console.error(`[db] ${this.mode} ${this.table} failed: ${de.message}`);
      return { data: null, error: de, count: null };
    }
  }

  private shape(rows: unknown[], count: number | null): DbResult<T> {
    if (this.mode !== "select" && !this.returning) return { data: null, error: null, count };
    if (this.head) return { data: null, error: null, count };
    if (this.one) {
      if (rows.length > 1) return { data: null, error: { message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116" }, count };
      if (rows.length === 0) {
        return this.one === "maybe" ? { data: null, error: null, count } : { data: null, error: { message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116" }, count };
      }
      return { data: rows[0] as T, error: null, count };
    }
    return { data: rows as T, error: null, count };
  }

  private splitFilters() {
    const own: Filter[] = [];
    const embedded = new Map<string, Filter[]>();
    for (const f of this.filters) {
      if (f.kind === "op" && /^[a-z_][a-z0-9_]*\.[a-z_]/i.test(f.path) && !f.path.includes("->")) {
        const [rel, col] = f.path.split(".");
        if (!embedded.has(rel)) embedded.set(rel, []);
        embedded.get(rel)!.push({ ...f, path: col });
      } else own.push(f);
    }
    return { own, embedded };
  }

  private async run(tx: Transaction, m: Meta): Promise<{ rows: unknown[]; count: number | null }> {
    const p = new Params();
    const t = ident(this.table);
    const colTypes = m.columns.get(this.table);
    if (!colTypes) throw Object.assign(new Error(`relation "public.${this.table}" does not exist`), { code: "42P01" });
    const { own, embedded } = this.splitFilters();

    if (this.mode === "select") {
      const node = parseSelect(this.selectStr ?? "*");
      const where = [...filterSql(m, p, this.table, "t0", own), ...innerExists(m, p, this.table, "t0", node, embedded)];
      const whereSql = where.length ? `where ${where.join(" and ")}` : "";
      let count: number | null = null;
      if (this.countMode) {
        const cp = new Params();
        const cwhere = [...filterSql(m, cp, this.table, "t0", own), ...innerExists(m, cp, this.table, "t0", node, embedded)];
        const r = await tx.query<{ n: number }>(`select count(*)::int as n from public.${t} t0 ${cwhere.length ? `where ${cwhere.join(" and ")}` : ""}`, cp.values);
        count = r.rows[0]?.n ?? 0;
        if (this.head) return { rows: [], count };
      }
      const order = this.orders.length
        ? `order by ${this.orders.map((o) => `${columnRef(m, this.table, "t0", o.col).sql} ${o.asc ? "asc" : "desc"}${o.nullsFirst === undefined ? "" : o.nullsFirst ? " nulls first" : " nulls last"}`).join(", ")}`
        : "";
      const json = nodeJson(m, p, this.table, "t0", node, embedded);
      const sql = `select ${json} as r from public.${t} t0 ${whereSql} ${order} ${this.lim != null ? `limit ${Math.max(0, Math.floor(this.lim))}` : ""} ${this.off != null ? `offset ${Math.max(0, Math.floor(this.off))}` : ""}`;
      const r = await tx.query<{ r: unknown }>(sql, p.values);
      return { rows: r.rows.map((x) => x.r), count };
    }

    const cast = (col: string) => {
      const type = colTypes.get(col);
      if (!type) throw Object.assign(new Error(`Column "${col}" of relation "${this.table}" does not exist`), { code: "42703" });
      return type;
    };
    const encode = (v: unknown, type: string) =>
      v !== null && typeof v === "object" && /json/.test(type) ? JSON.stringify(v) : Array.isArray(v) ? pgArray(v) : v;
    const ret = this.returning ? `returning ${nodeJson(m, p, this.table, "t0", parseSelect(this.selectStr ?? "*"), new Map())} as r` : "";

    if (this.mode === "insert" || this.mode === "upsert") {
      const cols = [...new Set(this.values.flatMap((v) => Object.keys(v).filter((k) => v[k] !== undefined)))];
      const rowsSql = this.values.map((v) => `(${cols.map((c) => (v[c] === undefined ? "default" : p.add(encode(v[c], cast(c)), cast(c)))).join(", ")})`);
      let sql = `insert into public.${t} as t0 (${cols.map(ident).join(", ")}) values ${rowsSql.join(", ")}`;
      if (this.mode === "upsert") {
        const target = (this.conflict ?? "id").split(",").map((c) => ident(c.trim())).join(", ");
        const updates = cols.filter((c) => !(this.conflict ?? "id").split(",").map((x) => x.trim()).includes(c));
        sql += updates.length ? ` on conflict (${target}) do update set ${updates.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(", ")}` : ` on conflict (${target}) do nothing`;
      }
      const r = await tx.query<{ r: unknown }>(`${sql} ${ret}`, p.values);
      return { rows: r.rows.map((x) => x.r), count: null };
    }

    const where = filterSql(m, p, this.table, "t0", own);
    if (!where.length) throw new Error(`Refusing to ${this.mode} without a filter`);
    if (this.mode === "update") {
      const v = this.values[0];
      const sets = Object.keys(v)
        .filter((k) => v[k] !== undefined)
        .map((k) => `${ident(k)} = ${p.add(encode(v[k], cast(k)), cast(k))}`);
      if (!sets.length) return { rows: [], count: null };
      const r = await tx.query<{ r: unknown }>(`update public.${t} as t0 set ${sets.join(", ")} where ${where.join(" and ")} ${ret}`, p.values);
      return { rows: r.rows.map((x) => x.r), count: null };
    }
    const r = await tx.query<{ r: unknown }>(`delete from public.${t} as t0 where ${where.join(" and ")} ${ret}`, p.values);
    return { rows: r.rows.map((x) => x.r), count: null };
  }
}

/** Calls a database function (business-rule RPC) as the current actor. */
export async function callRpc<T = unknown>(actor: Actor, name: string, args: Record<string, unknown> = {}): Promise<DbResult<T>> {
  try {
    const m = await meta();
    const proc = m.procs.get(name);
    if (!proc) return { data: null, error: { message: `Could not find the function public.${name}`, code: "PGRST202" } };
    const p = new Params();
    const named = Object.entries(args)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => {
        const idx = proc.argNames.indexOf(k);
        if (idx < 0) throw new Error(`Unknown argument ${k} for ${name}`);
        const type = proc.argTypes[idx];
        const val = Array.isArray(v) ? (/json/.test(type) ? JSON.stringify(v) : pgArray(v)) : v !== null && typeof v === "object" ? JSON.stringify(v) : v;
        return `${ident(k)} => ${p.add(val, type)}`;
      });
    const call = `public.${ident(name)}(${named.join(", ")})`;
    const data = await runAs(actor, async (tx) => {
      if (proc.returnsSet) return (await tx.query(`select to_jsonb(x) as r from ${call} x`, p.values)).rows.map((r) => (r as { r: unknown }).r);
      if (proc.returnType === "void") {
        await tx.query(`select ${call}`, p.values);
        return null;
      }
      const r = await tx.query<{ r: unknown }>(`select to_jsonb(${call}) as r`, p.values);
      return r.rows[0]?.r ?? null;
    });
    return { data: data as T, error: null };
  } catch (e) {
    const de = toDbError(e);
    if (!["P0001", "42501", "23505", "23503", "23514"].includes(de.code)) console.error(`[db] rpc ${name} failed: ${de.message}`);
    return { data: null, error: de };
  }
}
