"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { ClipboardPen, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { openMyJobCard } from "@/lib/actions/operator";

export function OpenCardButton({ jobId, label }: { jobId: string; label: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  return (
    <div>
      <Button
        size="xl"
        className="w-full"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await openMyJobCard(jobId);
            if (res?.error) setError(res.error);
            else if (res?.redirectTo) router.push(res.redirectTo);
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : <ClipboardPen />} {label}
      </Button>
      {error && <p className="mt-2 text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}
