import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/engine";

export const dynamic = "force-dynamic";

/** Deployment health check: confirms the built-in database is loaded. Reports booleans only. */
export async function GET() {
  try {
    const db = await getDb();
    const r = await db.query<{ jobs: number; users: number }>("select (select count(*)::int from public.jobs) as jobs, (select count(*)::int from auth.users) as users");
    return NextResponse.json(
      {
        ok: true,
        database: "embedded",
        jobs: r.rows[0].jobs,
        users: r.rows[0].users,
        email: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM_ADDRESS) ? "configured" : "simulated",
        ai: Boolean(process.env.OPENAI_API_KEY) ? "configured" : "off",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    console.error("[health]", e);
    return NextResponse.json({ ok: false, database: "failed to start" }, { status: 503 });
  }
}
