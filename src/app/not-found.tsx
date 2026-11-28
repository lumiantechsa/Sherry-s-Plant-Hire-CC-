import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <p className="font-display text-6xl font-bold text-brand">404</p>
      <h1 className="mt-2 font-display text-2xl font-bold uppercase">Not found</h1>
      <p className="mt-1 text-muted">That record doesn&apos;t exist, or you don&apos;t have access to it.</p>
      <Link href="/" className="mt-5 rounded-md bg-ink px-4 py-2 font-semibold text-white">Go to start</Link>
    </div>
  );
}
