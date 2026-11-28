"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import type { ActionState } from "@/lib/action-state";

/**
 * Runs a server action, with an optional confirmation dialog and reason field.
 * Shows the result inline; refreshes the page on success.
 */
export function ActionButton({
  action,
  children,
  confirm,
  reason,
  variant,
  size,
  className,
  disabled,
  onDone,
}: {
  action: (reason?: string) => Promise<ActionState>;
  children: React.ReactNode;
  confirm?: { title: string; description?: React.ReactNode; confirmLabel?: string };
  reason?: { label: string; placeholder?: string; required?: boolean };
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
  disabled?: boolean;
  onDone?: (state: ActionState) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const run = () => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await action(reason ? text.trim() : undefined);
      if (result?.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
      setText("");
      if (result?.message) setNotice(result.message);
      onDone?.(result);
      if (result?.redirectTo) router.push(result.redirectTo);
      else router.refresh();
    });
  };

  if (!confirm && !reason) {
    return (
      <span className="inline-flex flex-col items-start gap-1">
        <Button variant={variant} size={size} className={className} disabled={disabled || pending} onClick={run}>
          {pending && <Loader2 className="animate-spin" />}
          {children}
        </Button>
        {error && <span className="max-w-xs text-xs font-medium text-danger">{error}</span>}
        {notice && <span role="status" className="max-w-xs text-xs font-medium text-success">{notice}</span>}
      </span>
    );
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setError(null); }}>
      <DialogTrigger asChild>
        <Button variant={variant} size={size} className={className} disabled={disabled}>
          {children}
        </Button>
      </DialogTrigger>
      <DialogContent title={confirm?.title ?? "Confirm"} description={confirm?.description}>
        {reason && (
          <div className="mb-4 flex flex-col gap-1.5">
            <label className="text-[13px] font-semibold text-ink-2" htmlFor="action-reason">
              {reason.label}
            </label>
            <Textarea id="action-reason" value={text} onChange={(e) => setText(e.target.value)} placeholder={reason.placeholder} maxLength={500} />
          </div>
        )}
        {error && <p className="mb-3 rounded-md bg-danger-50 px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button variant={variant === "danger-outline" ? "danger" : (variant ?? "primary")} onClick={run} disabled={pending || (reason?.required && !text.trim())}>
            {pending && <Loader2 className="animate-spin" />}
            {confirm?.confirmLabel ?? "Confirm"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    {notice && <span role="status" className="max-w-sm select-all text-xs font-medium text-success">{notice}</span>}
    </span>
  );
}
