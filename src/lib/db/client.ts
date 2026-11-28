import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { runAs, type Actor } from "./engine";
import { callRpc, pgArray, QueryBuilder, toDbError, type DbError } from "./query";
import { hashPassword, verifyPassword } from "./password";

/**
 * Built-in data client. Exposes the same API shape the pages use
 * (from / rpc / auth / storage) on top of the embedded database, so no
 * external backend is needed. Typed with the generated Database types.
 */
export type DbClient = SupabaseClient<Database>;

export const SESSION_COOKIE = "sph_session";
const SESSION_TTL_S = 60 * 60 * 12;

const g = globalThis as unknown as { __sphSecret?: Buffer; __sphFiles?: Map<string, { bytes: Buffer; contentType: string }> };
function secret() {
  g.__sphSecret ??= process.env.SESSION_SECRET ? Buffer.from(process.env.SESSION_SECRET) : randomBytes(32);
  return g.__sphSecret;
}
export function fileStore() {
  g.__sphFiles ??= new Map();
  return g.__sphFiles;
}

const sign = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");
const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export function createSessionToken(userId: string) {
  const payload = `${userId}.${Math.floor(Date.now() / 1000) + SESSION_TTL_S}`;
  return `${payload}.${sign(payload)}`;
}
export function readSessionToken(token: string | undefined | null): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [uid, exp, sig] = parts;
  if (!safeEqual(sig, sign(`${uid}.${exp}`))) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  return /^[0-9a-f-]{36}$/i.test(uid) ? uid : null;
}

/** Short-lived signed URL for a private file. */
export function signFileUrl(bucket: string, path: string, ttlSeconds: number) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = sign(`${bucket}/${path}.${exp}`);
  return `/api/files/${encodeURIComponent(bucket)}/${path.split("/").map(encodeURIComponent).join("/")}?exp=${exp}&sig=${sig}`;
}
export function verifyFileSignature(bucket: string, path: string, exp: string | null, sig: string | null) {
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sig, sign(`${bucket}/${path}.${exp}`));
}

export interface CookieJar {
  get(name: string): string | undefined;
  set(name: string, value: string, maxAge: number): void;
  delete(name: string): void;
}

interface AuthUserRow {
  id: string;
  email: string;
  encrypted_password: string | null;
  banned_until: string | null;
  raw_app_meta_data: Record<string, unknown>;
  raw_user_meta_data: Record<string, unknown>;
}

const err = (message: string, code = "auth_error"): DbError => ({ message, code });

async function findUser(where: "id" | "email", value: string): Promise<AuthUserRow | null> {
  return runAs({ kind: "service" }, async (tx) => {
    const r = await tx.query<AuthUserRow>(
      `select id, email, encrypted_password, banned_until, raw_app_meta_data, raw_user_meta_data from auth.users where ${where === "id" ? "id = $1::uuid" : "lower(email) = lower($1)"}`,
      [value],
    );
    return r.rows[0] ?? null;
  });
}
const isBanned = (u: AuthUserRow) => Boolean(u.banned_until && new Date(u.banned_until).getTime() > Date.now());

function makeStorage(actorRef: () => Promise<Actor>) {
  return {
    from(bucket: string) {
      return {
        async upload(path: string, body: Blob | Buffer | ArrayBuffer | Uint8Array, opts?: { contentType?: string }) {
          try {
            const bytes = body instanceof Blob ? Buffer.from(await body.arrayBuffer()) : Buffer.from(body as ArrayBuffer);
            const contentType = opts?.contentType ?? (body instanceof Blob ? body.type : "application/octet-stream");
            await runAs(await actorRef(), async (tx) => {
              const b = await tx.query<{ file_size_limit: number | null; allowed_mime_types: string[] | null }>("select file_size_limit, allowed_mime_types from storage.buckets where id = $1", [bucket]);
              const cfg = b.rows[0];
              if (!cfg) throw Object.assign(new Error("Bucket not found"), { code: "404" });
              if (cfg.file_size_limit && bytes.length > Number(cfg.file_size_limit)) throw Object.assign(new Error("The file is too large"), { code: "413" });
              if (cfg.allowed_mime_types?.length && !cfg.allowed_mime_types.includes(contentType)) throw Object.assign(new Error("File type not allowed"), { code: "415" });
              // Row-level security on storage.objects decides whether this user may upload here.
              await tx.query("insert into storage.objects (bucket_id, name, mimetype, size) values ($1, $2, $3, $4)", [bucket, path, contentType, bytes.length]);
            });
            fileStore().set(`${bucket}/${path}`, { bytes, contentType });
            return { data: { path }, error: null };
          } catch (e) {
            const de = toDbError(e);
            return { data: null, error: { ...de, message: /row-level security/i.test(de.message) ? "new row violates row-level security policy" : de.message } };
          }
        },
        async remove(paths: string[]) {
          try {
            const removed = await runAs(await actorRef(), async (tx) =>
              (await tx.query<{ name: string }>("delete from storage.objects where bucket_id = $1 and name = any($2::text[]) returning name", [bucket, pgArray(paths)])).rows,
            );
            for (const r of removed) fileStore().delete(`${bucket}/${r.name}`);
            return { data: removed, error: null };
          } catch (e) {
            return { data: null, error: toDbError(e) };
          }
        },
        async createSignedUrls(paths: string[], expiresIn: number) {
          try {
            const visible = await runAs(await actorRef(), async (tx) =>
              (await tx.query<{ name: string }>("select name from storage.objects where bucket_id = $1 and name = any($2::text[])", [bucket, pgArray(paths)])).rows.map((r) => r.name),
            );
            return {
              data: paths.map((path) => ({ path, signedUrl: visible.includes(path) ? signFileUrl(bucket, path, expiresIn) : null, error: visible.includes(path) ? null : "Not found" })),
              error: null,
            };
          } catch (e) {
            return { data: null, error: toDbError(e) };
          }
        },
        async createSignedUrl(path: string, expiresIn: number) {
          const r = await this.createSignedUrls([path], expiresIn);
          const signedUrl = r.data?.[0]?.signedUrl ?? null;
          return signedUrl ? { data: { signedUrl }, error: null } : { data: null, error: err("Object not found", "404") };
        },
        async list() {
          try {
            const rows = await runAs(await actorRef(), async (tx) => (await tx.query<{ name: string }>("select name from storage.objects where bucket_id = $1", [bucket])).rows);
            return { data: rows, error: null };
          } catch (e) {
            return { data: null, error: toDbError(e) };
          }
        },
      };
    },
  };
}

/** Client for one request. `cookies` is the request's cookie jar (null in contexts that cannot set cookies). */
export function buildClient(opts: { cookies: CookieJar | null; service?: boolean }): DbClient {
  let userId: string | null = null;
  let resolved = Boolean(opts.service);
  const actor = (): Actor => (opts.service ? { kind: "service" } : userId ? { kind: "user", id: userId } : { kind: "anon" });

  async function resolveUser(): Promise<AuthUserRow | null> {
    const uid = readSessionToken(opts.cookies?.get(SESSION_COOKIE));
    if (!uid) return null;
    const u = await findUser("id", uid);
    if (!u || isBanned(u)) return null;
    return u;
  }
  const ready = (async () => {
    if (resolved) return;
    const u = await resolveUser();
    userId = u?.id ?? null;
    resolved = true;
  })();

  const client = {
    from(table: string) {
      const qb = new QueryBuilder(actor(), table);
      // Defer actor resolution until the query runs.
      return new Proxy(qb, {
        get(target, prop, receiver) {
          if (prop === "then") {
            return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
              ready.then(() => {
                (target as unknown as { actor: Actor }).actor = actor();
                return target.then(res, rej);
              });
          }
          const v = Reflect.get(target, prop, receiver);
          return typeof v === "function"
            ? (...args: unknown[]) => {
                const out = v.apply(target, args);
                return out === target ? receiver : out;
              }
            : v;
        },
      });
    },
    async rpc(fn: string, args?: Record<string, unknown>) {
      await ready;
      return callRpc(actor(), fn, args);
    },
    storage: makeStorage(async () => {
      await ready;
      return actor();
    }),
    auth: {
      async getUser() {
        await ready;
        if (!userId) return { data: { user: null }, error: err("Auth session missing!") };
        const u = await findUser("id", userId);
        if (!u) return { data: { user: null }, error: err("User not found") };
        return { data: { user: { id: u.id, email: u.email, app_metadata: u.raw_app_meta_data, user_metadata: u.raw_user_meta_data } }, error: null };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const u = await findUser("email", email);
        if (!u || !verifyPassword(password, u.encrypted_password)) return { data: { user: null, session: null }, error: err("Invalid login credentials", "invalid_credentials") };
        if (isBanned(u)) return { data: { user: null, session: null }, error: err("User is banned", "user_banned") };
        await runAs({ kind: "service" }, (tx) => tx.query("update auth.users set last_sign_in_at = now() where id = $1", [u.id]));
        opts.cookies?.set(SESSION_COOKIE, createSessionToken(u.id), SESSION_TTL_S);
        userId = u.id;
        resolved = true;
        return { data: { user: { id: u.id, email: u.email }, session: {} }, error: null };
      },
      async signOut() {
        opts.cookies?.delete(SESSION_COOKIE);
        userId = null;
        return { error: null };
      },
      async updateUser({ password }: { password?: string }) {
        await ready;
        if (!userId) return { data: { user: null }, error: err("Not signed in") };
        if (password) await runAs({ kind: "service" }, (tx) => tx.query("update auth.users set encrypted_password = $1, updated_at = now() where id = $2", [hashPassword(password), userId]));
        return { data: { user: { id: userId } }, error: null };
      },
      async resetPasswordForEmail() {
        // No outbound email in the built-in version: management sets a temporary password under Users.
        return { data: {}, error: null };
      },
      admin: {
        async createUser(a: { email: string; password?: string; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> }) {
          if (!opts.service) return { data: { user: null }, error: err("Not allowed") };
          try {
            const row = await runAs({ kind: "service" }, async (tx) =>
              (
                await tx.query<{ id: string; email: string }>(
                  `insert into auth.users (email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
                   values ($1, $2, now(), $3::jsonb, $4::jsonb, 'authenticated', 'authenticated') returning id, email`,
                  [a.email.trim().toLowerCase(), hashPassword(a.password ?? randomBytes(18).toString("base64url")), JSON.stringify({ provider: "email", ...(a.app_metadata ?? {}) }), JSON.stringify(a.user_metadata ?? {})],
                )
              ).rows[0],
            );
            return { data: { user: row }, error: null };
          } catch (e) {
            const de = toDbError(e);
            return { data: { user: null }, error: de.code === "23505" ? err("A user with this email address has already been registered", "email_exists") : de };
          }
        },
        async updateUserById(id: string, a: { app_metadata?: Record<string, unknown>; ban_duration?: string; password?: string }) {
          if (!opts.service) return { data: { user: null }, error: err("Not allowed") };
          await runAs({ kind: "service" }, async (tx) => {
            if (a.app_metadata) await tx.query("update auth.users set raw_app_meta_data = raw_app_meta_data || $1::jsonb where id = $2", [JSON.stringify(a.app_metadata), id]);
            if (a.ban_duration) await tx.query("update auth.users set banned_until = $1 where id = $2", [a.ban_duration === "none" ? null : new Date(Date.now() + 100 * 365 * 86_400_000).toISOString(), id]);
            if (a.password) await tx.query("update auth.users set encrypted_password = $1 where id = $2", [hashPassword(a.password), id]);
          });
          return { data: { user: { id } }, error: null };
        },
      },
    },
  };
  return client as unknown as DbClient;
}
