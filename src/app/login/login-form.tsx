"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginAction, type LoginState } from "./actions";

const initialState: LoginState = { step: "email" };

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, initialState);

  if (state.step === "code") {
    return (
      <form action={formAction} className="flex flex-col gap-4">
        <input type="hidden" name="email" value={state.email} />
        <p className="text-sm text-muted-foreground">
          If <span className="font-medium text-foreground">{state.email}</span> has an
          OHI account, we just emailed it a 6-digit code.
        </p>
        <div className="flex flex-col gap-2">
          <Label htmlFor="code">Sign-in code</Label>
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            placeholder="123456"
            className="h-12 text-center text-2xl tracking-[0.5em]"
            autoFocus
            required
          />
        </div>
        {state.error && <p className="text-sm text-destructive">{state.error}</p>}
        <Button type="submit" name="intent" value="verify" size="lg" disabled={pending}>
          {pending ? "Checking…" : "Sign in"}
        </Button>
        <div className="flex justify-between text-sm">
          <Button type="submit" name="intent" value="send" variant="link" className="px-0" disabled={pending} formNoValidate>
            Send a new code
          </Button>
          <Button type="submit" name="intent" value="reset" variant="link" className="px-0" disabled={pending} formNoValidate>
            Use a different email
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          defaultValue={state.email}
          className="h-12 text-base"
          autoFocus
          required
        />
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" name="intent" value="send" size="lg" disabled={pending}>
        {pending ? "Sending…" : "Email me a sign-in code"}
      </Button>
    </form>
  );
}

const NOTICES: Record<string, string> = {
  inactive: "Your account is turned off. Ask the office if you think this is a mistake.",
  "link-expired": "That sign-in link didn't work or has expired. Request a new code below.",
};

export function LoginNotice() {
  const reason = useSearchParams().get("reason");
  const message = reason ? NOTICES[reason] : undefined;
  if (!message) return null;
  return (
    <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
      {message}
    </p>
  );
}
