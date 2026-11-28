import { NextResponse, type NextRequest } from "next/server";
import { fileStore, verifyFileSignature } from "@/lib/db/client";
import { getDb } from "@/lib/db/engine";

export const runtime = "nodejs";

/**
 * Serves stored files. Private buckets require a short-lived signed URL
 * (issued only after the storage access rules allowed the user to see it);
 * the branding bucket (logo) is public.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ bucket: string; path: string[] }> }) {
  const { bucket, path } = await params;
  const name = path.map(decodeURIComponent).join("/");
  if (name.includes("..")) return new NextResponse("Not found", { status: 404 });
  const db = await getDb();
  const b = await db.query<{ public: boolean }>("select public from storage.buckets where id = $1", [bucket]);
  if (!b.rows[0]) return new NextResponse("Not found", { status: 404 });
  if (!b.rows[0].public) {
    const sp = request.nextUrl.searchParams;
    if (!verifyFileSignature(bucket, name, sp.get("exp"), sp.get("sig"))) return new NextResponse("Link expired or invalid", { status: 403 });
  }
  const file = fileStore().get(`${bucket}/${name}`);
  if (!file) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.contentType,
      "Cache-Control": b.rows[0].public ? "public, max-age=300" : "private, max-age=600",
      "X-Content-Type-Options": "nosniff",
      ...(file.contentType === "image/svg+xml" ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" } : {}),
    },
  });
}
