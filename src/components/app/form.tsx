"use client";
import * as React from "react";
import { useFormStatus } from "react-dom";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Label } from "@/components/ui/input";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/utils";

export function Field({ label, name, error, hint, required, children, className }: {
  label: string;
  name?: string;
  error?: string[] | string;
  hint?: React.ReactNode;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const msg = Array.isArray(error) ? error[0] : error;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={name}>
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </Label>
      {children}
      {msg ? <p className="text-xs font-medium text-danger">{msg}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

const PendingContext = React.createContext(false);

/**
 * Form bound to a useActionState dispatcher. Unlike <form action>, it does not
 * reset the fields after submitting, so users keep their input on validation errors.
 */
export function ActionForm({ action, pending, children, ...props }: Omit<React.FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit"> & {
  action: (fd: FormData) => void;
  pending: boolean;
}) {
  return (
    <PendingContext.Provider value={pending}>
      <form
        {...props}
        onSubmit={(e) => {
          e.preventDefault();
          const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
          const fd = new FormData(e.currentTarget, submitter);
          React.startTransition(() => action(fd));
        }}
      >
        {children}
      </form>
    </PendingContext.Provider>
  );
}

export function SubmitButton({ children, pendingText, ...props }: ButtonProps & { pendingText?: string }) {
  const status = useFormStatus();
  const ctxPending = React.useContext(PendingContext);
  const pending = status.pending || ctxPending;
  return (
    <Button type="submit" disabled={pending || props.disabled} {...props}>
      {pending && <Loader2 className="animate-spin" />}
      {pending ? (pendingText ?? "Saving…") : children}
    </Button>
  );
}

export function FormMessage({ state }: { state: ActionState }) {
  if (!state) return null;
  if (state.error)
    return (
      <div role="alert" className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger-50 px-3 py-2.5 text-sm text-danger">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{state.error}</span>
      </div>
    );
  if (state.message)
    return (
      <div role="status" className="flex items-start gap-2 rounded-md border border-success/30 bg-success-50 px-3 py-2.5 text-sm text-success">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{state.message}</span>
      </div>
    );
  return null;
}

export function Alert({ tone = "warning", title, children, className }: {
  tone?: "warning" | "danger" | "info" | "success";
  title?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  const tones = {
    warning: "border-warning/30 bg-warning-50 text-[#8a4b03]",
    danger: "border-danger/30 bg-danger-50 text-danger",
    info: "border-info/25 bg-info-50 text-[#1d4ed8]",
    success: "border-success/30 bg-success-50 text-success",
  };
  return (
    <div className={cn("rounded-md border px-3 py-2.5 text-sm", tones[tone], className)}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={cn(title && "mt-0.5")}>{children}</div>}
    </div>
  );
}
