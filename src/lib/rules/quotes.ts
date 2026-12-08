import { linesSubtotal } from "./invoicing";
import { sumCents, toCents, type Cents } from "./money";

/** A quote's own status. (The job's Quote column is a separate, derived status.) */
export type QuoteState = "draft" | "sent" | "approved" | "rejected" | "revised";

/** The job-level Quote status shown on the dashboard. */
export type JobQuoteStatus = "no_quote" | "quote_needed" | "quote_in_draft" | "quote_approved";

export type QuoteLine = { description: string; quantity: number; rate: Cents };

/** Quote subtotal. Sales tax is added by QuickBooks at invoicing, not on the quote. */
export function quoteSubtotal(lines: Pick<QuoteLine, "quantity" | "rate">[]): Cents {
  return linesSubtotal(lines);
}

/** Only drafts can be edited; anything that has gone out is revised instead. */
export function canEditQuote(state: QuoteState): boolean {
  return state === "draft";
}

/**
 * Where a quote can move next. Mirrors private.guard_quote_update() in the database.
 * "Revised" is only reached through Revise, which also makes the new draft.
 */
const NEXT: Record<QuoteState, QuoteState[]> = {
  draft: ["sent", "approved", "rejected"],
  sent: ["approved", "rejected", "revised"],
  approved: ["revised"],
  rejected: ["revised"],
  revised: [],
};

export function canMoveQuote(from: QuoteState, to: QuoteState): boolean {
  return NEXT[from].includes(to);
}

export function canReviseQuote(state: QuoteState): boolean {
  return canMoveQuote(state, "revised");
}

/**
 * The job's Quote status, from the statuses of its quotes.
 * Mirrors private.sync_service_call_quote_status() in the database.
 */
export function jobQuoteStatus(states: QuoteState[]): JobQuoteStatus {
  if (states.includes("approved")) return "quote_approved";
  if (states.some((s) => s === "draft" || s === "sent")) return "quote_in_draft";
  if (states.length > 0) return "no_quote"; // only declined or revised quotes left
  return "quote_needed"; // all deleted: someone started one, so it's still needed
}

/**
 * Sum of a job's approved quotes (a job can have several, e.g. main scope plus add-ons).
 * Invoices are measured against this. Null if none are approved.
 */
export function approvedQuoteTotal(quotes: { status: QuoteState; subtotal: Cents }[]): Cents | null {
  const approved = quotes.filter((q) => q.status === "approved");
  return approved.length ? sumCents(approved.map((q) => q.subtotal)) : null;
}

export type QuoteLineRow = { description: string; quantity: string; rate: string };

const MAX_QUANTITY = 1_000_000;

/**
 * Lines as typed in the quote editor -> validated lines with rates in cents.
 * Fully blank rows are skipped. Rates may be negative (a discount line).
 */
export function parseQuoteLines(rows: QuoteLineRow[]): { lines: QuoteLine[] } | { error: string } {
  const lines: QuoteLine[] = [];

  for (const [index, row] of rows.entries()) {
    const description = row.description.trim();
    const quantityText = row.quantity.trim();
    const rateText = row.rate.trim();
    if (!description && !quantityText && !rateText) continue;

    const n = index + 1;
    if (!description) return { error: `Line ${n}: describe the work or material.` };

    const quantity = quantityText === "" ? 1 : Number(quantityText.replace(/,/g, ""));
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { error: `Line ${n}: quantity must be more than 0.` };
    }
    if (quantity >= MAX_QUANTITY) return { error: `Line ${n}: quantity is too large.` };
    if (Math.round(quantity * 1000) !== Number((quantity * 1000).toFixed(6))) {
      return { error: `Line ${n}: use at most 3 decimal places for quantity.` };
    }

    const rate = toCents(rateText);
    if (rate === null) return { error: `Line ${n}: enter a price.` };

    lines.push({ description, quantity, rate });
  }

  if (lines.length === 0) return { error: "Add at least one line." };
  return { lines };
}
