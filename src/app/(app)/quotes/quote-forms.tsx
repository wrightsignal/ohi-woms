"use client";

import { useActionState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Field,
  FormError,
  SubmitButton,
  useActionResult,
  useCloseSheet,
} from "@/components/forms/form-kit";
import type { ActionState } from "@/lib/forms";
import { LineItems, type EditorLine } from "@/components/forms/line-items";
import { deleteQuote, emailQuote, reviseQuote, saveQuote, setQuoteStatus } from "./actions";

const empty: ActionState = {};

// Editor ------------------------------------------------------------------------------------

export type { EditorLine };

/** Create a quote, or edit a draft. Lines are plain text: description, qty, rate. */
export function QuoteEditor({
  serviceCallId,
  quoteId,
  defaults,
}: {
  serviceCallId: string;
  quoteId?: string;
  defaults: { scope: string; notes: string; validUntil: string; lines: EditorLine[] };
}) {
  const [state, formAction, pending] = useActionState(saveQuote, empty);
  useActionResult(state);
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="service_call_id" value={serviceCallId} />
      {quoteId && <input type="hidden" name="quote_id" value={quoteId} />}

      <Field label="Scope of work" htmlFor="scope" hint="Printed above the line items.">
        <Textarea id="scope" name="scope" defaultValue={defaults.scope} rows={4} />
      </Field>

      <LineItems initial={defaults.lines} note="Sales tax, if any, is added at invoicing." />

      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <Field label="Notes" htmlFor="notes" hint="Printed below the total (exclusions, lead times…).">
          <Textarea id="notes" name="notes" defaultValue={defaults.notes} rows={3} />
        </Field>
        <Field label="Valid until" htmlFor="valid_until">
          <Input id="valid_until" name="valid_until" type="date" defaultValue={defaults.validUntil} />
        </Field>
      </div>

      <FormError state={state} />
      <div>
        <SubmitButton pending={pending}>{quoteId ? "Save quote" : "Create quote"}</SubmitButton>
      </div>
    </form>
  );
}

// Status, revise, delete ----------------------------------------------------------------------

/** One-button forms for Mark as sent / Approve / Decline. */
export function QuoteStatusButton({
  id,
  status,
  label,
  variant = "outline",
  confirm,
}: {
  id: string;
  status: "sent" | "approved" | "rejected";
  label: string;
  variant?: "default" | "outline";
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState(setQuoteStatus, empty);
  useActionResult(state, undefined, { toastErrors: true });
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" variant={variant} disabled={pending}>
        {label}
      </Button>
    </form>
  );
}

export function ReviseQuoteButton({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState(reviseQuote, empty);
  useActionResult(state, undefined, { toastErrors: true });
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm("Make a new draft from this quote? This one will be marked Revised.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="outline" disabled={pending}>
        Revise
      </Button>
    </form>
  );
}

export function DeleteQuoteButton({ id, approved = false }: { id: string; approved?: boolean }) {
  const [state, formAction, pending] = useActionState(deleteQuote, empty);
  useActionResult(state, undefined, { toastErrors: true });
  const question = approved
    ? "Delete this approved quote? It comes off the job's approved total. This can't be undone."
    : "Delete this draft quote?";
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(question)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" className="text-destructive" disabled={pending}>
        <Trash2 /> {approved ? "Delete quote" : "Delete draft"}
      </Button>
    </form>
  );
}

// Email -----------------------------------------------------------------------------------------

export type RecipientOption = { email: string; name: string; detail: string };

/** Optional: email the quote PDF to people picked from the list and/or typed in. */
export function EmailQuoteForm({
  id,
  recipients,
  defaultSubject,
  defaultMessage,
  action = emailQuote,
  what = "quote",
}: {
  id: string;
  recipients: RecipientOption[];
  defaultSubject: string;
  defaultMessage: string;
  /** Change orders reuse this form with their own email action. */
  action?: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  what?: string;
}) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(action, empty);
  useActionResult(state, close);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={id} />
      {recipients.length > 0 && (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">To</legend>
          {recipients.map((r) => (
            <label key={r.email} className="flex items-start gap-2 rounded-md px-1 py-1 text-sm hover:bg-accent/50">
              <input type="checkbox" name="to" value={r.email} className="mt-1 size-4" />
              <span className="min-w-0">
                <span className="font-medium">{r.name}</span>{" "}
                <span className="text-muted-foreground">
                  · {r.detail} · <span className="break-all">{r.email}</span>
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <Field
        label={recipients.length > 0 ? "Other addresses" : "To"}
        htmlFor="extra"
        hint="Separate several with commas."
      >
        <Input id="extra" name="extra" type="text" inputMode="email" placeholder="name@example.com" />
      </Field>
      <Field label="Subject" htmlFor="subject">
        <Input id="subject" name="subject" defaultValue={defaultSubject} required />
      </Field>
      <Field label="Message" htmlFor="message" hint={`The ${what} is attached as a PDF.`}>
        <Textarea id="message" name="message" defaultValue={defaultMessage} rows={6} />
      </Field>
      <FormError state={state} />
      <SubmitButton pending={pending} pendingText="Sending…">
        Send email
      </SubmitButton>
    </form>
  );
}
