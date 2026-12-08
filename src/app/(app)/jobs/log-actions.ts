"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { appUrl, escapeHtml, sendEmail } from "@/lib/email";
import type { ActionState } from "@/lib/forms";
import { ownerColumns, storagePrefix, targetHref, type LogTarget } from "@/lib/log-target";
import { findMentions } from "@/lib/mentions";
import { createClient } from "@/lib/supabase/server";

/**
 * These actions are called by the phone's upload queue, which may retry after a
 * dropped connection. Ids come from the phone, and a repeat of something already
 * saved counts as success, so retries never create duplicates.
 */

const UNIQUE_VIOLATION = "23505";

export type QueueResult = { ok: true } | { ok: false; error: string; retry: boolean };

const targetSchema = z.object({ kind: z.enum(["service_call", "project"]), id: z.uuid() });

const logSchema = z.object({
  id: z.uuid(),
  target: targetSchema,
  body: z.string().trim().max(10_000),
  logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function createDailyLog(input: z.input<typeof logSchema>): Promise<QueueResult> {
  const me = await getCurrentUser();
  const parsed = logSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That log couldn't be read.", retry: false };
  const { id, target, body, logDate } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("daily_logs")
    .insert({ id, ...ownerColumns(target), body, log_date: logDate, author_id: me.id });

  if (error?.code === UNIQUE_VIOLATION) return { ok: true }; // already saved on an earlier try
  if (error) {
    // 42501 = not allowed (e.g. taken off the job). Retrying won't help.
    const denied = error.code === "42501";
    return { ok: false, error: denied ? "You're no longer on this job." : "Couldn't save the log.", retry: !denied };
  }

  await notifyMentions({ logId: id, target, body, authorId: me.id, authorName: me.full_name });
  refresh();
  return { ok: true };
}

/** "26-0001 (Surgery Center)" or "26-P-001 Vine St Fit-Out", plus a one-line description. */
async function describeTarget(target: LogTarget): Promise<{ label: string; detail: string | null } | null> {
  const supabase = await createClient();
  if (target.kind === "project") {
    const { data } = await supabase.from("projects").select("project_number, name").eq("id", target.id).maybeSingle();
    return data ? { label: `${data.project_number} ${data.name}`, detail: null } : null;
  }
  const { data } = await supabase
    .from("service_call_list")
    .select("job_number, site_label, issue_description")
    .eq("id", target.id)
    .maybeSingle();
  return data ? { label: `${data.job_number} (${data.site_label})`, detail: data.issue_description } : null;
}

async function notifyMentions(log: {
  logId: string;
  target: LogTarget;
  body: string;
  authorId: string;
  authorName: string;
}) {
  if (!log.body.includes("@")) return;
  const supabase = await createClient();

  const { data: people } = await supabase.from("profiles").select("id, full_name, email").eq("active", true);
  const mentioned = findMentions(
    log.body,
    (people ?? []).map((p) => ({ id: p.id, name: p.full_name })),
  ).filter((id) => id !== log.authorId);
  if (mentioned.length === 0) return;

  const job = await describeTarget(log.target);
  const jobLabel = job?.label ?? "a job";
  const link = appUrl(targetHref(log.target));

  const rows = await Promise.all(
    mentioned.map(async (userId) => {
      const person = people!.find((p) => p.id === userId)!;
      const sent = await sendEmail({
        to: [{ email: person.email, name: person.full_name }],
        subject: `${log.authorName} tagged you on ${jobLabel}`,
        text: `${log.authorName} tagged you in a daily log on ${jobLabel}${job?.detail ? `: ${job.detail}` : ""}.\n\n${log.body}\n\nOpen the job: ${link}`,
        html: `<p><strong>${escapeHtml(log.authorName)}</strong> tagged you in a daily log on <strong>${escapeHtml(jobLabel)}</strong>${job?.detail ? `: ${escapeHtml(job.detail)}` : ""}.</p>
<blockquote style="border-left:3px solid #ddd;margin:0;padding-left:12px;white-space:pre-line">${escapeHtml(log.body)}</blockquote>
<p><a href="${link}">Open the job</a></p>`,
      });
      return { daily_log_id: log.logId, user_id: userId, notified_at: sent ? new Date().toISOString() : null };
    }),
  );

  const { error } = await supabase.from("daily_log_mentions").insert(rows);
  if (error && error.code !== UNIQUE_VIOLATION) console.error("Couldn't record mentions", error.message);
}

const attachmentSchema = z.object({
  id: z.uuid(),
  target: targetSchema,
  dailyLogId: z.uuid().nullable(),
  path: z.string(),
  fileName: z.string().min(1).max(255),
  contentType: z.string().max(255).nullable(),
  size: z.number().int().nonnegative(),
});

/** Records a file the phone already uploaded to storage. */
export async function recordAttachment(input: z.input<typeof attachmentSchema>): Promise<QueueResult> {
  const me = await getCurrentUser();
  const parsed = attachmentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That file couldn't be read.", retry: false };
  const a = parsed.data;
  if (!a.path.startsWith(storagePrefix(a.target))) {
    return { ok: false, error: "That file is in the wrong place.", retry: false };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("attachments").insert({
    id: a.id,
    ...ownerColumns(a.target),
    daily_log_id: a.dailyLogId,
    storage_path: a.path,
    file_name: a.fileName,
    content_type: a.contentType,
    size_bytes: a.size,
    uploaded_by: me.id,
  });
  if (error?.code === UNIQUE_VIOLATION) return { ok: true };
  if (error) {
    const denied = error.code === "42501";
    return { ok: false, error: denied ? "You're no longer on this job." : "Couldn't save the file.", retry: !denied };
  }

  refresh();
  return { ok: true };
}

export async function deleteDailyLog(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentUser();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Something went wrong. Reload and try again." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("daily_logs").delete().eq("id", id.data).select("id");
  if (error || data.length === 0) return { error: "Couldn't delete that log." };

  refresh();
  return { ok: true, message: "Log deleted. Its photos stay in Files." };
}

export async function deleteAttachment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentUser();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Something went wrong. Reload and try again." };

  const supabase = await createClient();
  const { data: file } = await supabase.from("attachments").select("storage_path").eq("id", id.data).maybeSingle();
  if (!file) return { error: "That file is already gone." };

  const { data, error } = await supabase.from("attachments").delete().eq("id", id.data).select("id");
  if (error || data.length === 0) return { error: "Only the person who added a file (or the office) can remove it." };
  await supabase.storage.from("job-files").remove([file.storage_path]);

  refresh();
  return { ok: true, message: "File removed." };
}
