import "server-only";
import { cookies } from "next/headers";
import { buildClient, type DbClient } from "./client";

/** Data client bound to the signed-in user's session cookie. Row-level security applies. */
export async function createClient(): Promise<DbClient> {
  const store = await cookies();
  return buildClient({
    cookies: {
      get: (name) => store.get(name)?.value,
      set: (name, value, maxAge) => {
        try {
          store.set(name, value, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge });
        } catch {
          // Server Components cannot set cookies; sign-in only happens in server actions.
        }
      },
      delete: (name) => {
        try {
          store.delete(name);
        } catch {
          /* see above */
        }
      },
    },
  });
}

export type DbServer = DbClient;
