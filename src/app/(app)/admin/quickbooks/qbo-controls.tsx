"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FormError, useActionResult } from "@/components/forms/form-kit";
import type { ActionState } from "@/lib/forms";
import { disconnectQbo, testQboConnection } from "./actions";

const empty: ActionState = {};

export function TestConnectionButton() {
  const [state, formAction, pending] = useActionState(testQboConnection, empty);
  useActionResult(state);
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Checking…" : "Test connection"}
      </Button>
      <FormError state={state} />
    </form>
  );
}

export function DisconnectButton() {
  const [state, formAction, pending] = useActionState(disconnectQbo, empty);
  useActionResult(state, undefined, { toastErrors: true });
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm("Disconnect QuickBooks? Nothing will sync until an admin connects it again.")) e.preventDefault();
      }}
    >
      <Button type="submit" variant="ghost" className="text-destructive" disabled={pending}>
        Disconnect
      </Button>
    </form>
  );
}
