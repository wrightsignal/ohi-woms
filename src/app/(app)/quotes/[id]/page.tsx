import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, Eye, Mail } from "lucide-react";
import { z } from "zod";
import { SheetForm } from "@/components/forms/form-kit";
import { StatusBadge } from "@/components/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { COMPANY } from "@/lib/company";
import { formatDate, formatTime } from "@/lib/format";
import { QUOTE_STATE } from "@/lib/labels";
import { getQuote } from "@/lib/quotes";
import { formatMoney } from "@/lib/rules/money";
import { canEditQuote, canMoveQuote, canReviseQuote } from "@/lib/rules/quotes";
import { createClient } from "@/lib/supabase/server";
import {
  DeleteQuoteButton,
  EmailQuoteForm,
  QuoteEditor,
  QuoteStatusButton,
  ReviseQuoteButton,
  type RecipientOption,
} from "../quote-forms";

export const metadata: Metadata = { title: "Quote" };

const quantityFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });

/** People the quote could be emailed to: the customer's contacts, the on-site contact, OHI office staff. */
async function recipientOptions(
  customerId: string,
  onsite: { name: string | null; email: string | null },
): Promise<RecipientOption[]> {
  const supabase = await createClient();
  const [{ data: contacts }, { data: staff }] = await Promise.all([
    supabase.from("contacts").select("name, title, email").eq("customer_id", customerId).not("email", "is", null).order("name"),
    supabase.from("profiles").select("full_name, email").eq("active", true).in("role", ["admin", "office"]).order("full_name"),
  ]);

  const options: RecipientOption[] = [];
  const add = (email: string | null, name: string, detail: string) => {
    const e = email?.trim().toLowerCase();
    if (e && !options.some((o) => o.email === e)) options.push({ email: e, name, detail });
  };
  for (const c of contacts ?? []) add(c.email, c.name, c.title || "Customer contact");
  add(onsite.email, onsite.name || "On-site contact", "On-site contact");
  for (const p of staff ?? []) add(p.email, p.full_name, COMPANY.name);
  return options;
}

export default async function QuotePage({ params }: PageProps<"/quotes/[id]">) {
  await requireRole("admin", "office");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const quote = await getQuote(id);
  if (!quote) notFound();
  const job = quote.service_call!;
  const customer = job.customer!;
  const editable = canEditQuote(quote.status);
  const emailable = quote.status === "draft" || quote.status === "sent";

  const recipients = emailable
    ? await recipientOptions(customer.id, { name: job.onsite_contact_name, email: job.onsite_contact_email })
    : [];

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <Link href={`/jobs/${job.id}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-4" /> {job.job_number} · {job.issue_description}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Quote {quote.quote_number}</h1>
            <StatusBadge status={QUOTE_STATE[quote.status]} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {customer.name}
            {quote.author && ` · by ${quote.author.full_name}`}
            {quote.sent_at && ` · sent ${formatDate(quote.sent_at)}`}
            {quote.approved_at && ` · approved ${formatDate(quote.approved_at)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/quotes/${quote.id}/pdf`} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
            <Eye /> View PDF
          </a>
          <a
            href={`/quotes/${quote.id}/pdf?download=1`}
            aria-label="Download PDF"
            className={buttonVariants({ variant: "outline", size: "icon" })}
          >
            <Download />
          </a>
        </div>
      </div>

      {/* What happens next. Emailing is optional; a quote can be approved straight from draft. */}
      {quote.status !== "revised" && (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-2">
            {emailable && (
              <SheetForm
                title={`Email quote ${quote.quote_number}`}
                description="Optional. You can also download the PDF and send it yourself."
                trigger={
                  <Button variant={quote.status === "draft" ? "default" : "outline"}>
                    <Mail /> {quote.status === "sent" ? "Email again" : "Email quote"}
                  </Button>
                }
              >
                <EmailQuoteForm
                  id={quote.id}
                  recipients={recipients}
                  defaultSubject={`Quote ${quote.quote_number} from ${COMPANY.name}`}
                  defaultMessage={`Hello,\n\nAttached is our quote for ${job.issue_description.toLowerCase()} at ${job.site!.name || job.site!.address_line1}. Let us know if you have any questions or would like to proceed.\n\nThank you,`}
                />
              </SheetForm>
            )}
            {canMoveQuote(quote.status, "sent") && (
              <QuoteStatusButton id={quote.id} status="sent" label="Mark as sent" />
            )}
            {canMoveQuote(quote.status, "approved") && (
              <QuoteStatusButton
                id={quote.id}
                status="approved"
                label="Approve"
                variant={quote.status === "sent" ? "default" : "outline"}
                confirm="Mark this quote approved by the customer?"
              />
            )}
            {canMoveQuote(quote.status, "rejected") && (
              <QuoteStatusButton
                id={quote.id}
                status="rejected"
                label="Decline"
                confirm="Mark this quote declined by the customer?"
              />
            )}
            {canReviseQuote(quote.status) && <ReviseQuoteButton id={quote.id} />}
            {(editable || quote.status === "approved") && (
              <div className="ml-auto">
                <DeleteQuoteButton id={quote.id} approved={quote.status === "approved"} />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {editable ? (
        <Card>
          <CardContent>
            <QuoteEditor
              serviceCallId={job.id}
              quoteId={quote.id}
              defaults={{
                scope: quote.scope ?? "",
                notes: quote.notes ?? "",
                validUntil: quote.valid_until ?? "",
                lines: quote.quote_lines.map((l) => ({
                  description: l.description,
                  quantity: String(Number(l.quantity)),
                  rate: (l.rate_cents / 100).toFixed(2),
                })),
              }}
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex flex-col gap-4">
            {quote.status === "revised" && (
              <p className="rounded-md bg-muted p-3 text-sm">This quote was replaced by a revision. It&apos;s kept for the record.</p>
            )}
            {quote.scope && (
              <div>
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Scope of work</p>
                <p className="mt-1 text-sm whitespace-pre-line">{quote.scope}</p>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-2 font-medium">Description</th>
                    <th className="py-2 text-right font-medium">Qty</th>
                    <th className="py-2 text-right font-medium">Rate</th>
                    <th className="py-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {quote.quote_lines.map((l) => (
                    <tr key={l.id} className="border-b align-top">
                      <td className="py-2 pr-3">{l.description}</td>
                      <td className="py-2 text-right tabular-nums">{quantityFmt.format(Number(l.quantity))}</td>
                      <td className="py-2 text-right tabular-nums">{formatMoney(l.rate_cents)}</td>
                      <td className="py-2 text-right tabular-nums">{formatMoney(l.amount_cents ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3} className="pt-3 text-right font-medium">
                      Total
                    </td>
                    <td className="pt-3 text-right text-base font-semibold tabular-nums">{formatMoney(quote.subtotal_cents)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="flex flex-wrap justify-between gap-3 text-sm">
              {quote.notes ? <p className="whitespace-pre-line">{quote.notes}</p> : <span />}
              {quote.valid_until && <p className="text-muted-foreground">Valid until {formatDate(quote.valid_until)}</p>}
            </div>
          </CardContent>
        </Card>
      )}

      {quote.quote_sends.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Emailed</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col divide-y text-sm">
            {quote.quote_sends.map((s) => (
              <div key={s.id} className="py-2 first:pt-0 last:pb-0">
                <p>
                  {formatDate(s.sent_at)} {formatTime(s.sent_at)}
                  {s.sender && <span className="text-muted-foreground"> · by {s.sender.full_name}</span>}
                </p>
                <p className="break-all text-muted-foreground">
                  To {Array.isArray(s.recipients) ? s.recipients.join(", ") : ""}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
