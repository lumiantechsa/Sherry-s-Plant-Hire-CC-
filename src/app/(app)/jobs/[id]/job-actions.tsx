"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { ClipboardPlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { openJobCardAsStaff } from "@/lib/actions/jobs";

export function OpenCardControl({ jobId, today }: { jobId: string; today: string }) {
  const router = useRouter();
  const [date, setDate] = React.useState(today);
  const [pending, start] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="w-40" aria-label="Job card date" />
        <Button
          variant="dark"
          disabled={pending || !date}
          onClick={() =>
            start(async () => {
              setError(null);
              const res = await openJobCardAsStaff(jobId, date);
              if (res?.error) setError(res.error);
              else if (res?.redirectTo) router.push(res.redirectTo);
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" /> : <ClipboardPlus />} Open job card
        </Button>
      </div>
      {error && <p className="text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}
