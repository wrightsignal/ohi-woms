"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { CO_BUCKET } from "@/lib/buckets";
import { changeOrderFileName, changeOrderPdfData, getChangeOrder } from "@/lib/change-orders";
import { COMPANY } from "@/lib/company";
import { escapeHtml, sendEmail } from "@/lib/email";
import { firstError, formObject, optionalMoney, optionalText, requiredText, type ActionState } from "@/lib/forms";
import { renderQuotePdf } from "@/lib/pdf/quote-pdf";
import { parseQuoteLines } from "@/lib/rules/quotes";
import { createClient } from "@/lib/supabase/server";

// Change orders are office-only, built like quotes. Every action re-checks the role.

const STAFF = ["admin", "office"] as const;
const RELOAD = "Something went wrong. Reload and try again.";

const optionalDate = z.preprocess(
  (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null),
  z.iso.date("Enter a valid date.").nullable(),
);

const saveSchema = z.object({
  project_id: z.uuid(),
  change_order_id: z.preprocess((v) => (v ? v : null), z.uuid().nullable()),
  description: requiredText("Give the change order a short description."),
  gc_co_number: optionalText,
  due_date: optionalDate,
  scope: optionalText,
  notes: optionalText,
});

/** Create a change order, or save changes to a draft or sent one. Lines arrive as line_* fields. */
export async function saveChangeOrder(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const parsed = saveSchema.safeParse(formObject(formData));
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
  const { data: id, error } = await supabase.rpc("save_change_order", {
    p_project_id: input.project_id,
    p_description: input.description,
    p_lines: lines.lines.map((l) => ({ description: l.description, quantity: l.quantity, rate_cents: l.rate })),
    p_change_order_id: input.change_order_id ?? undefined,
    p_gc_co_number: input.gc_co_number ?? undefined,
    p_due_date: input.due_date ?? undefined,
    p_scope: input.scope ?? undefined,
    p_notes: input.notes ?? undefined,
  });
  if (error || !id) {
    console.error("save_change_order failed", error);
    return { error: "Couldn't save the change order. Reload and try again." };
  }

  if (!input.change_order_id) redirect(`/change-orders/${id}?created=1`);
  refresh();
  return { ok: true, message: "Change order saved." };
}

const statusSchema = z.object({ id: z.uuid(), status: z.enum(["draft", "sent", "approved", "rejected"]) });

const STATUS_MESSAGE = {
  draft: "Back to draft. You can edit it again.",
  sent: "Marked as sent.",
  approved: "Change order approved.",
  rejected: "Marked as rejected.",
} as const;

/** Record the GC's answer, mark it sent, or reopen it as a draft to edit. */
export async function setChangeOrderStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const parsed = statusSchema.safeParse({ id: formData.get("id"), status: formData.get("status") });
  if (!parsed.success) return { error: RELOAD };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("change_orders")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id)
    .select("id");
  if (error || !data?.length) return { error: "Couldn't update the change order. Try again." };
  refresh();
  return { ok: true, message: STATUS_MESSAGE[parsed.data.status] };
}

const detailsSchema = z.object({
  id: z.uuid(),
  project_id: z.uuid(),
  cost: optionalMoney,
  file_path: optionalText,
  file_name: optionalText,
  remove_file: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});

/** Our cost and the signed copy. Editable at any status (the signed copy comes back after approval). */
export async function saveChangeOrderDetails(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const parsed = detailsSchema.safeParse(formObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const d = parsed.data;
  if (d.file_path && !d.file_path.startsWith(`${d.project_id}/`)) return { error: RELOAD };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("change_orders")
    .select("file_path")
    .eq("id", d.id)
    .eq("project_id", d.project_id)
    .maybeSingle();
  if (!existing) return { error: RELOAD };

  // A new file replaces the old one; "remove" clears it.
  const replacing = Boolean(d.file_path) || d.remove_file;
  const { error } = await supabase
    .from("change_orders")
    .update(
      replacing
        ? { cost_cents: d.cost, file_path: d.file_path, file_name: d.file_name }
        : { cost_cents: d.cost },
    )
    .eq("id", d.id);
  if (error) return { error: "Couldn't save. Try again." };
  if (replacing && existing.file_path && existing.file_path !== d.file_path) {
    await supabase.storage.from(CO_BUCKET).remove([existing.file_path]);
  }
  refresh();
  return { ok: true, message: "Saved." };
}

export async function deleteChangeOrder(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: RELOAD };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("change_orders")
    .delete()
    .eq("id", id.data)
    .select("project_id, file_path");
  if (error || !data?.length) return { error: "Couldn't delete the change order." };
  if (data[0].file_path) await supabase.storage.from(CO_BUCKET).remove([data[0].file_path]);
  redirect(`/projects/${data[0].project_id}#change-orders`);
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

/** Email the change order as a PDF. Optional: it can also be downloaded and sent by hand. */
export async function emailChangeOrder(_prev: ActionState, formData: FormData): Promise<ActionState> {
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

  const co = await getChangeOrder(id);
  if (!co) return { error: RELOAD };
  if (co.status !== "draft" && co.status !== "sent") {
    return { error: "Only draft or sent change orders can be emailed. Move it back to draft first." };
  }

  const pdf = renderQuotePdf(changeOrderPdfData(co, { asSent: true }));
  const body = message ?? "";
  const sent = await sendEmail({
    to: recipients.map((email) => ({ email })),
    subject,
    replyTo: user.email,
    text: `${body}\n\nThe change order is attached as a PDF.\n\n${user.full_name}\n${COMPANY.name}`.trim(),
    html: `${body ? `<p>${escapeHtml(body).replaceAll("\n", "<br>")}</p>` : ""}
      <p>The change order is attached as a PDF.</p>
      <p>${escapeHtml(user.full_name)}<br>${escapeHtml(COMPANY.name)}</p>`,
    attachments: [
      {
        filename: changeOrderFileName(co.project!.project_number, co.co_number),
        content: pdf,
        contentType: "application/pdf",
      },
    ],
  });
  if (!sent) return { error: "The email didn't go out. Try again, or download the PDF and send it yourself." };

  const supabase = await createClient();
  const { error: logError } = await supabase.from("change_order_sends").insert({ change_order_id: id, recipients, subject });
  if (logError) console.error("Couldn't record change order send", logError);

  if (co.status === "draft") {
    const { error } = await supabase.from("change_orders").update({ status: "sent" }).eq("id", id);
    if (error) console.error("Couldn't mark change order sent", error);
  }

  refresh();
  return {
    ok: true,
    message: `Change order emailed to ${recipients.length === 1 ? recipients[0] : `${recipients.length} people`}.`,
  };
}
