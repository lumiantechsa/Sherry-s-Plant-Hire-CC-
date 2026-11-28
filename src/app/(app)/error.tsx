"use client";
import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <AlertTriangle className="h-10 w-10 text-warning" />
      <h1 className="mt-3 font-display text-2xl font-bold uppercase">Something went wrong</h1>
      <p className="mt-1 max-w-md text-sm text-muted">The page could not be loaded. Try again — if it keeps happening, contact support{error.digest ? ` (ref ${error.digest})` : ""}.</p>
      <Button className="mt-4" onClick={reset}>Try again</Button>
    </div>
  );
}
