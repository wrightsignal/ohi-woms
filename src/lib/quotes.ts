import "server-only";
import { formatAddress } from "@/lib/format";
import type { QuotePdfData } from "@/lib/pdf/quote-pdf";
import { createClient } from "@/lib/supabase/server";

const QUOTE_SELECT = `
  id, quote_number, status, scope, notes, valid_until, subtotal_cents, sent_at, approved_at,
  created_at, revises_quote_id, service_call_id,
  author:profiles(full_name),
  quote_lines(id, position, description, quantity, rate_cents, amount_cents),
  quote_sends(id, sent_at, recipients, subject, sender:profiles(full_name)),
  service_call:service_calls(
    id, job_number, issue_description, onsite_contact_name, onsite_contact_email,
    customer:customers(id, name, billing_address),
    site:sites(name, address_line1, address_line2, city, state, zip)
  )`;

/** A quote with its lines, send history, job, customer and site. Null if missing or not allowed. */
export async function getQuote(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotes")
    .select(QUOTE_SELECT)
    .eq("id", id)
    .order("position", { referencedTable: "quote_lines" })
    .order("sent_at", { referencedTable: "quote_sends", ascending: false })
    .maybeSingle();
  if (error) throw new Error("Couldn't load the quote.");
  if (!data?.service_call?.customer || !data.service_call.site) return null;
  return data;
}

export type QuoteDetail = NonNullable<Awaited<ReturnType<typeof getQuote>>>;

/** What the PDF needs from a loaded quote. `asSent` prints it as a final quote even if still a draft. */
export function quotePdfData(quote: QuoteDetail, { asSent = false } = {}): QuotePdfData {
  const job = quote.service_call!;
  return {
    quoteNumber: quote.quote_number,
    isDraft: quote.status === "draft" && !asSent,
    date: quote.sent_at ?? new Date().toISOString(),
    validUntil: quote.valid_until,
    customerName: job.customer!.name,
    billingAddress: job.customer!.billing_address,
    siteLabel: job.site!.name,
    siteAddress: formatAddress(job.site!),
    jobNumber: job.job_number,
    scope: quote.scope,
    notes: quote.notes,
    lines: quote.quote_lines.map((l) => ({
      description: l.description,
      quantity: Number(l.quantity),
      rate: l.rate_cents,
      amount: l.amount_cents ?? 0,
    })),
    subtotal: quote.subtotal_cents,
    preparedBy: quote.author?.full_name ?? null,
  };
}

/** "26-0042-Q1.pdf" */
export function quoteFileName(quoteNumber: string): string {
  return `OHI-Quote-${quoteNumber.replace(/[^\w-]/g, "")}.pdf`;
}
