"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { checkbox, firstError, formObject, requiredText, type ActionState } from "@/lib/forms";
import { jobsViewConfigSchema } from "@/lib/jobs-view";
import { createClient } from "@/lib/supabase/server";

const saveSchema = z.object({
  name: requiredText("Name the view."),
  shared: checkbox,
  config: z.string().transform((s, ctx) => {
    try {
      return jobsViewConfigSchema.parse(JSON.parse(s));
    } catch {
      ctx.addIssue({ code: "custom", message: "Something went wrong. Reload and try again." });
      return z.NEVER;
    }
  }),
});

/** Saves the dashboard's current filters, columns and sort as a named view. */
export async function saveJobsView(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireRole("admin", "office");
  const parsed = saveSchema.safeParse(formObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("saved_views")
    .insert({ page: "jobs", owner_id: me.id, ...parsed.data })
    .select("id")
    .single();
  if (error) return { error: "Couldn't save the view. Try again." };

  refresh();
  return { ok: true, message: `Saved "${parsed.data.name}".`, id: data.id };
}

export async function deleteJobsView(id: string): Promise<ActionState> {
  await requireRole("admin", "office");
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { error: "Something went wrong. Reload and try again." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("saved_views").delete().eq("id", parsed.data).select("id");
  if (error || data.length === 0) return { error: "Couldn't delete that view." };

  refresh();
  return { ok: true, message: "View deleted." };
}
