"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { COMPANY } from "@/lib/company";
import { escapeHtml, sendEmail } from "@/lib/email";
import { firstError, optionalText, requiredText, type ActionState } from "@/lib/forms";
import { renderQuotePdf } from "@/lib/pdf/quote-pdf";
import { getQuote, quoteFileName, quotePdfData } from "@/lib/quotes";
import { canMoveQuote, parseQuoteLines } from "@/lib/rules/quotes";
import { createClient } from "@/lib/supabase/server";

const STAFF = ["admin", "office"] as const;
const RELOAD = "Something went wrong. Reload and try again.";

const optionalDate = z.preprocess(
  (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null),
  z.iso.date("Enter a valid date.").nullable(),
);

const saveSchema = z.object({
  service_call_id: z.uuid(),
  quote_id: z.preprocess((v) => (v ? v : null), z.uuid().nullable()),
  scope: optionalText,
  notes: optionalText,
  valid_until: optionalDate,
});

/** Create a quote, or save changes to a draft. Lines arrive as parallel line_* fields. */
export async function saveQuote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const parsed = saveSchema.safeParse({
    service_call_id: formData.get("service_call_id"),
    quote_id: formData.get("quote_id"),
    scope: formData.get("scope"),
    notes: formData.get("notes"),
    valid_until: formData.get("valid_until"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const input = parsed.data;

  const descriptions = formData.getAll("line_description").map(String);
  const quantities = formData.getAll("line_quantity").map(String);
  const rates = formData.getAll("line_rate").map(String);
  const lines = parseQuoteLines(
    descriptions.map((description, i) => ({ description, quantity: quantities[i] ?? "", rate: rates[i] ?? "" })),
  );
  if ("error" in lines) return { error: lines.error };

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("save_quote", {
    p_service_call_id: input.service_call_id,
    p_lines: lines.lines.map((l) => ({ description: l.description, quantity: l.quantity, rate_cents: l.rate })),
    p_quote_id: input.quote_id ?? undefined,
    p_scope: input.scope ?? undefined,
    p_notes: input.notes ?? undefined,
    p_valid_until: input.valid_until ?? undefined,
  });
  if (error || !id) {
    console.error("save_quote failed", error);
    return { error: "Couldn't save the quote. Reload and try again." };
  }

  if (!input.quote_id) redirect(`/quotes/${id}?created=1`);
  refresh();
  return { ok: true, message: "Quote saved." };
}

const statusSchema = z.object({ id: z.uuid(), status: z.enum(["sent", "approved", "rejected"]) });

const STATUS_MESSAGE = {
  sent: "Marked as sent.",
  approved: "Quote approved.",
  rejected: "Marked as declined.",
} as const;

/** Mark sent (handed over some other way), approved, or declined. */
export async function setQuoteStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const parsed = statusSchema.safeParse({ id: formData.get("id"), status: formData.get("status") });
  if (!parsed.success) return { error: RELOAD };
  const { id, status } = parsed.data;

  const supabase = await createClient();
  const { data: quote } = await supabase.from("quotes").select("status").eq("id", id).maybeSingle();
  if (!quote) return { error: RELOAD };
  if (!canMoveQuote(quote.status, status)) return { error: "That quote has already moved on. Reload to see it." };

  const { data, error } = await supabase.from("quotes").update({ status }).eq("id", id).select("id");
  if (error?.code === "23505") {
    return { error: "This job already has an approved quote. Revise that one first if this replaces it." };
  }
  if (error || !data?.length) return { error: "Couldn't update the quote. Try again." };

  refresh();
  return { ok: true, message: STATUS_MESSAGE[status] };
}

/** Copy a sent or decided quote into a new draft; the original is marked Revised. */
export async function reviseQuote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: RELOAD };

  const supabase = await createClient();
  const { data: newId, error } = await supabase.rpc("revise_quote", { p_quote_id: id.data });
  if (error || !newId) return { error: "Couldn't revise the quote. Reload and try again." };

  redirect(`/quotes/${newId}?revised=1`);
}

/** Delete a draft. (Anything that has gone out is kept.) */
export async function deleteQuote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: RELOAD };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotes")
    .delete()
    .eq("id", id.data)
    .eq("status", "draft")
    .select("service_call_id");
  if (error || !data?.length) return { error: "Only drafts can be deleted." };

  redirect(`/jobs/${data[0].service_call_id}`);
}

// Emailing ---------------------------------------------------------------------------------

const emailSchema = z.object({
  id: z.uuid(),
  subject: requiredText("Add a subject."),
  message: optionalText,
});

/** Splits "a@x.com, b@y.com; c@z.com" into addresses. */
function splitEmails(text: string): string[] {
  return text
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** Email the quote as a PDF. Optional: a quote never has to be emailed. */
export async function emailQuote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole(...STAFF);
  const parsed = emailSchema.safeParse({
    id: formData.get("id"),
    subject: formData.get("subject"),
    message: formData.get("message"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { id, subject, message } = parsed.data;

  const picked = formData.getAll("to").map((v) => String(v).trim().toLowerCase());
  const typed = splitEmails(String(formData.get("extra") ?? ""));
  const recipients = [...new Set([...picked, ...typed])];
  if (recipients.length === 0) return { error: "Pick or type at least one email address." };
  const bad = recipients.find((e) => !z.email().safeParse(e).success);
  if (bad) return { error: `"${bad}" isn't a valid email address.` };
  if (recipients.length > 20) return { error: "That's a lot of recipients. Send to 20 or fewer." };

  const quote = await getQuote(id);
  if (!quote) return { error: RELOAD };
  if (quote.status !== "draft" && quote.status !== "sent") {
    return { error: "Only draft or sent quotes can be emailed. Revise it to send a new version." };
  }

  const pdf = renderQuotePdf(quotePdfData(quote, { asSent: true }));
  const body = message ?? "";
  const sent = await sendEmail({
    to: recipients.map((email) => ({ email })),
    subject,
    replyTo: user.email,
    text: `${body}\n\nThe quote is attached as a PDF.\n\n${user.full_name}\n${COMPANY.name}`.trim(),
    html: `${body ? `<p>${escapeHtml(body).replaceAll("\n", "<br>")}</p>` : ""}
      <p>The quote is attached as a PDF.</p>
      <p>${escapeHtml(user.full_name)}<br>${escapeHtml(COMPANY.name)}</p>`,
    attachments: [{ filename: quoteFileName(quote.quote_number), content: pdf, contentType: "application/pdf" }],
  });
  if (!sent) return { error: "The email didn't go out. Try again, or download the PDF and send it yourself." };

  const supabase = await createClient();
  const { error: logError } = await supabase.from("quote_sends").insert({ quote_id: id, recipients, subject });
  if (logError) console.error("Couldn't record quote send", logError);

  if (quote.status === "draft") {
    const { error } = await supabase.from("quotes").update({ status: "sent" }).eq("id", id);
    if (error) console.error("Couldn't mark quote sent", error);
  }

  refresh();
  return { ok: true, message: `Quote emailed to ${recipients.length === 1 ? recipients[0] : `${recipients.length} people`}.` };
}
