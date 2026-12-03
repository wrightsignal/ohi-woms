"use client";

import { createContext, use, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { ActionState } from "@/lib/forms";

/** Label + input + optional hint, stacked. */
export function Field({
  label,
  htmlFor,
  hint,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function FormError({ state }: { state: ActionState }) {
  if (!state.error) return null;
  return <p className="text-sm text-destructive">{state.error}</p>;
}

export function SubmitButton({
  pending,
  children,
  pendingText = "Saving…",
  ...props
}: React.ComponentProps<typeof Button> & { pending: boolean; pendingText?: string }) {
  return (
    <Button type="submit" disabled={pending} {...props}>
      {pending ? pendingText : children}
    </Button>
  );
}

/**
 * Shows a toast for a finished action, and runs onOk once per successful submit.
 * Errors show as toasts only when `toastErrors` is set (forms usually show them inline).
 */
export function useActionResult(
  state: ActionState,
  onOk?: (state: ActionState) => void,
  { toastErrors = false }: { toastErrors?: boolean } = {},
) {
  const onOkRef = useRef(onOk);
  useEffect(() => {
    onOkRef.current = onOk;
  });

  useEffect(() => {
    if (state.ok) {
      if (state.message) toast.success(state.message);
      onOkRef.current?.(state);
    } else if (state.error && toastErrors) {
      toast.error(state.error);
    }
  }, [state, toastErrors]);
}

const SheetCloseContext = createContext<() => void>(() => {});

/** Inside a SheetForm: call to close the panel (e.g. after saving). */
export function useCloseSheet() {
  return use(SheetCloseContext);
}

/** A button that opens a side panel holding a form. The form closes it with useCloseSheet(). */
export function SheetForm({
  trigger,
  title,
  description,
  children,
}: {
  trigger: React.ReactElement;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={trigger} />
      <SheetContent className="w-full overflow-y-auto p-4 sm:max-w-lg">
        <SheetHeader className="p-0">
          <SheetTitle>{title}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        <SheetCloseContext value={() => setOpen(false)}>
          {/* Remount each time it opens so forms start fresh. */}
          {open && children}
        </SheetCloseContext>
      </SheetContent>
    </Sheet>
  );
}
