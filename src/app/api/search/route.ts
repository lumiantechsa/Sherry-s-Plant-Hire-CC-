import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { globalSearch } from "@/lib/search";
import { rateLimit } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !isStaff(user.role)) return NextResponse.json({ results: [] }, { status: 403 });
  if (!rateLimit(`search:${user.id}`, 120, 60_000).ok) return NextResponse.json({ results: [] }, { status: 429 });
  const q = request.nextUrl.searchParams.get("q") ?? "";
  const db = await createClient();
  const results = await globalSearch(db, q, 4);
  return NextResponse.json({ results });
}
