"use client";

import { useActionState, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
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
import { formatMoney, lineAmount, toCents } from "@/lib/rules/money";
import { deleteQuote, emailQuote, reviseQuote, saveQuote, setQuoteStatus } from "./actions";

const empty: ActionState = {};

// Editor ------------------------------------------------------------------------------------

export type EditorLine = { description: string; quantity: string; rate: string };

type Row = EditorLine & { key: number };

/** A blank row with a key no other row has. */
const blankRow = (rows: Row[]): Row => ({
  key: rows.reduce((max, r) => Math.max(max, r.key), -1) + 1,
  description: "",
  quantity: "1",
  rate: "",
});

/** Live amount for a typed row, or null while it isn't a valid number yet. */
function rowAmount(row: EditorLine): number | null {
  const quantity = row.quantity.trim() === "" ? 1 : Number(row.quantity.replace(/,/g, ""));
  const rate = toCents(row.rate);
  if (!Number.isFinite(quantity) || rate === null) return null;
  return lineAmount(quantity, rate);
}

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
  const [rows, setRows] = useState<Row[]>(() =>
    defaults.lines.length > 0 ? defaults.lines.map((l, i) => ({ ...l, key: i })) : [blankRow([])],
  );

  const update = (key: number, change: Partial<EditorLine>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const move = (index: number, by: number) =>
    setRows((rs) => {
      const next = [...rs];
      const [row] = next.splice(index, 1);
      next.splice(index + by, 0, row);
      return next;
    });
  const remove = (key: number) =>
    setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== key) : [blankRow(rs)]));

  const subtotal = rows.reduce((sum, r) => sum + (rowAmount(r) ?? 0), 0);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="service_call_id" value={serviceCallId} />
      {quoteId && <input type="hidden" name="quote_id" value={quoteId} />}

      <Field label="Scope of work" htmlFor="scope" hint="Printed above the line items.">
        <Textarea id="scope" name="scope" defaultValue={defaults.scope} rows={4} />
      </Field>

      <div className="flex flex-col gap-2">
        <div className="hidden grid-cols-[1fr_5rem_7rem_6rem_5.5rem] gap-2 text-xs font-medium text-muted-foreground sm:grid">
          <span>Description</span>
          <span className="text-right">Qty</span>
          <span className="text-right">Rate</span>
          <span className="text-right">Amount</span>
          <span />
        </div>
        {rows.map((row, i) => {
          const amount = rowAmount(row);
          return (
            <div
              key={row.key}
              className="grid grid-cols-[1fr_1fr_1fr] gap-2 rounded-md border p-2 sm:grid-cols-[1fr_5rem_7rem_6rem_5.5rem] sm:items-center sm:border-0 sm:p-0"
            >
              <Input
                name="line_description"
                value={row.description}
                onChange={(e) => update(row.key, { description: e.target.value })}
                placeholder="Labor, material, trip charge…"
                aria-label={`Line ${i + 1} description`}
                className="col-span-3 sm:col-span-1"
                maxLength={500}
              />
              <Input
                name="line_quantity"
                value={row.quantity}
                onChange={(e) => update(row.key, { quantity: e.target.value })}
                inputMode="decimal"
                aria-label={`Line ${i + 1} quantity`}
                className="text-right"
              />
              <Input
                name="line_rate"
                value={row.rate}
                onChange={(e) => update(row.key, { rate: e.target.value })}
                inputMode="decimal"
                placeholder="0.00"
                aria-label={`Line ${i + 1} rate`}
                className="text-right"
              />
              <span className="self-center text-right text-sm tabular-nums">
                {amount === null ? "—" : formatMoney(amount)}
              </span>
              <div className="col-span-3 flex justify-end sm:col-span-1">
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Move down"
                  disabled={i === rows.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove line" onClick={() => remove(row.key)}>
                  <Trash2 className="text-destructive" />
                </Button>
              </div>
            </div>
          );
        })}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <Button type="button" variant="outline" size="sm" onClick={() => setRows((rs) => [...rs, blankRow(rs)])}>
            <Plus /> Add line
          </Button>
          <p className="text-sm">
            Total <span className="ml-2 text-lg font-semibold tabular-nums">{formatMoney(subtotal)}</span>
          </p>
        </div>
        <p className="text-right text-xs text-muted-foreground">Sales tax, if any, is added at invoicing.</p>
      </div>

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
}: {
  id: string;
  recipients: RecipientOption[];
  defaultSubject: string;
  defaultMessage: string;
}) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(emailQuote, empty);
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
      <Field label="Message" htmlFor="message" hint="The quote is attached as a PDF.">
        <Textarea id="message" name="message" defaultValue={defaultMessage} rows={6} />
      </Field>
      <FormError state={state} />
      <SubmitButton pending={pending} pendingText="Sending…">
        Send email
      </SubmitButton>
    </form>
  );
}
