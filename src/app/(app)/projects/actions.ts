"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser, isStaff, requireRole } from "@/lib/auth";
import { parseCustomerSite, saveCustomerSite } from "@/lib/customer-site";
import { checkbox, firstError, formObject, optionalId, optionalText, requiredText, type ActionState } from "@/lib/forms";
import { ohiLocalToIso, ohiToday } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const STAFF = ["admin", "office"] as const;
const RELOAD = "Something went wrong. Reload and try again.";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const optionalDate = z.preprocess(
  (v) => (typeof v === "string" && v !== "" ? v : null),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.").nullable(),
);

const optionalWholeNumber = z.preprocess(
  (v) => (typeof v === "string" && v.trim() !== "" ? Number(v.replace(/,/g, "")) : null),
  z.number("Enter a number.").int("Use a whole number.").positive("Use a number above 0.").nullable(),
);

const projectFields = {
  name: requiredText("Name the project."),
  job_type: optionalText,
  square_feet: optionalWholeNumber,
  permit_obtained: checkbox,
  start_date: optionalDate,
  end_date: optionalDate,
  foreman_id: optionalId,
  pm_id: optionalId,
  notes: optionalText,
};

function crewIds(formData: FormData): string[] | null {
  const ids = formData.getAll("crew_ids").map(String);
  return ids.every((id) => z.uuid().safeParse(id).success) ? [...new Set(ids)] : null;
}

function datesProblem(start: string | null, end: string | null): string | null {
  return start && end && end < start ? "The end date can't be before the start date." : null;
}

async function replaceCrew(supabase: Supabase, projectId: string, ids: string[], foremanId: string | null) {
  await supabase.from("project_crew").delete().eq("project_id", projectId);
  const crew = ids.filter((id) => id !== foremanId);
  if (crew.length > 0) {
    await supabase.from("project_crew").insert(crew.map((user_id) => ({ project_id: projectId, user_id })));
  }
}

// Creating -------------------------------------------------------------------------------

const createSchema = z.object({ ...projectFields, opportunity_id: optionalId });

/** New project: can add the GC and job address on the way, like a new service call. */
export async function createProject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const data = formObject(formData);
  const parsed = createSchema.safeParse(data);
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { opportunity_id, ...fields } = parsed.data;
  const datesError = datesProblem(fields.start_date, fields.end_date);
  if (datesError) return { error: datesError };
  const crew = crewIds(formData);
  if (!crew) return { error: RELOAD };

  const choice = parseCustomerSite(data);
  if ("error" in choice) return choice;

  const supabase = await createClient();
  const saved = await saveCustomerSite(supabase, choice);
  if ("error" in saved) return saved;

  const { data: project, error } = await supabase
    .from("projects")
    .insert({
      ...fields,
      customer_id: saved.customerId,
      site_id: saved.siteId,
      opportunity_id,
      status: fields.start_date && fields.start_date <= ohiToday() ? "active" : "upcoming",
    })
    .select("id")
    .single();
  if (error) return { error: "Couldn't create the project. Try again." };

  await replaceCrew(supabase, project.id, crew, fields.foreman_id);

  if (opportunity_id) {
    await supabase
      .from("opportunities")
      .update({
        status: "approved",
        converted_at: new Date().toISOString(),
        converted_project_id: project.id,
        customer_id: saved.customerId,
        site_id: saved.siteId,
      })
      .eq("id", opportunity_id);
  }

  redirect(`/projects/${project.id}?created=1`);
}

// Editing --------------------------------------------------------------------------------

const updateSchema = z.object({
  ...projectFields,
  id: z.uuid(),
  status: z.enum(["upcoming", "active", "on_hold", "complete"]),
  site_id: z.uuid("Pick the job address."),
});

/** Office edit of the project header, foreman, PM and crew. */
export async function updateProject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const parsed = updateSchema.safeParse(formObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { id, ...fields } = parsed.data;
  const datesError = datesProblem(fields.start_date, fields.end_date);
  if (datesError) return { error: datesError };
  const crew = crewIds(formData);
  if (!crew) return { error: RELOAD };

  const supabase = await createClient();
  const { data: current } = await supabase.from("projects").select("customer_id").eq("id", id).maybeSingle();
  if (!current) return { error: RELOAD };
  const { data: site } = await supabase.from("sites").select("customer_id").eq("id", fields.site_id).maybeSingle();
  if (site?.customer_id !== current.customer_id) return { error: "Pick one of the GC's addresses." };

  const { error } = await supabase.from("projects").update(fields).eq("id", id);
  if (error) return { error: "Couldn't save the project. Try again." };
  await replaceCrew(supabase, id, crew, fields.foreman_id);

  refresh();
  return { ok: true, message: "Project saved." };
}

/** Which of the GC's contacts are on this project. */
export async function setProjectContacts(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const id = z.uuid().safeParse(formData.get("id"));
  const contactIds = z.array(z.uuid()).safeParse(formData.getAll("contact_ids").map(String));
  if (!id.success || !contactIds.success) return { error: RELOAD };

  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("customer_id").eq("id", id.data).maybeSingle();
  if (!project) return { error: RELOAD };
  const { data: allowed } = await supabase.from("contacts").select("id").eq("customer_id", project.customer_id);
  const allowedIds = new Set((allowed ?? []).map((c) => c.id));
  const chosen = [...new Set(contactIds.data)].filter((c) => allowedIds.has(c));

  const { error } = await supabase.from("project_contacts").delete().eq("project_id", id.data);
  if (error) return { error: "Couldn't save the contacts. Try again." };
  if (chosen.length > 0) {
    const { error: insertError } = await supabase
      .from("project_contacts")
      .insert(chosen.map((contact_id) => ({ project_id: id.data, contact_id })));
    if (insertError) return { error: "Couldn't save the contacts. Try again." };
  }

  refresh();
  return { ok: true, message: "Contacts saved." };
}

// Stages ---------------------------------------------------------------------------------

const stageName = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() : ""),
  z.string().min(1, "Name the stage.").max(100, "Keep the stage name under 100 characters."),
);

const stageSchema = z.object({
  id: z.uuid(),
  name: stageName.optional(),
  status: z.enum(["not_started", "in_progress", "complete", "blocked"]),
  percent_complete: z.preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : null),
    z.number("Enter a % from 0 to 100.").int("Use a whole %.").min(0).max(100, "Use a % from 0 to 100.").nullable(),
  ),
  notes: optionalText,
  start_date: optionalDate,
  finish_date: optionalDate,
});

/** Anyone on the project updates status, % and notes; only the office renames and moves dates. */
export async function updateStage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  const parsed = stageSchema.safeParse(formObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { id, name, start_date, finish_date, ...changes } = parsed.data;

  const row = {
    ...changes,
    // Complete means 100%, Not Started means 0: keep the number in step.
    percent_complete:
      changes.status === "complete" ? 100 : changes.status === "not_started" ? null : changes.percent_complete,
    ...(isStaff(user.role) ? { start_date, finish_date, ...(name ? { name } : {}) } : {}),
  };
  if (isStaff(user.role)) {
    const datesError = datesProblem(start_date, finish_date);
    if (datesError) return { error: datesError.replace("end", "finish") };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("stages").update(row).eq("id", id).select("id");
  if (error || !data?.length) return { error: "Couldn't save the stage. Try again." };

  refresh();
  return { ok: true, message: "Stage saved." };
}

const addStageSchema = z.object({
  project_id: z.uuid(),
  name: stageName,
  start_date: optionalDate,
  finish_date: optionalDate,
});

/** Office: add a stage after the last one. */
export async function addStage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const parsed = addStageSchema.safeParse(formObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const d = parsed.data;
  const datesError = datesProblem(d.start_date, d.finish_date);
  if (datesError) return { error: datesError.replace("end", "finish") };

  const supabase = await createClient();
  const { data: last } = await supabase
    .from("stages")
    .select("position")
    .eq("project_id", d.project_id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("stages").insert({ ...d, position: (last?.position ?? 0) + 1 });
  if (error) return { error: "Couldn't add the stage. Try again." };

  refresh();
  return { ok: true, message: "Stage added." };
}

/** Office: remove a stage. Its budget goes with it; inspections tied to it stay, unlinked. */
export async function deleteStage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: RELOAD };

  const supabase = await createClient();
  const { data, error } = await supabase.from("stages").delete().eq("id", id.data).select("id");
  if (error || !data?.length) return { error: "Couldn't remove the stage. Try again." };

  refresh();
  return { ok: true, message: "Stage removed." };
}

// Inspections ----------------------------------------------------------------------------

const inspectionSchema = z.object({
  project_id: z.uuid(),
  inspection_id: optionalId,
  name: requiredText("Name the inspection."),
  stage_id: optionalId,
  date: optionalDate,
  time: z.preprocess((v) => (typeof v === "string" && v !== "" ? v : null), z.string().regex(/^\d{2}:\d{2}$/).nullable()),
  result: z.enum(["scheduled", "passed", "failed"]),
  notes: optionalText,
});

export async function saveInspection(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentUser();
  const parsed = inspectionSchema.safeParse(formObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { project_id, inspection_id, date, time, ...fields } = parsed.data;
  if (time && !date) return { error: "Add the date too." };

  const row = { ...fields, scheduled_at: date ? ohiLocalToIso(date, time ?? "08:00") : null };
  const supabase = await createClient();
  const { data, error } = inspection_id
    ? await supabase.from("inspections").update(row).eq("id", inspection_id).eq("project_id", project_id).select("id")
    : await supabase.from("inspections").insert({ ...row, project_id }).select("id");
  if (error || !data?.length) return { error: "Couldn't save the inspection. Try again." };

  refresh();
  return { ok: true, message: inspection_id ? "Inspection saved." : "Inspection added." };
}

export async function deleteInspection(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentUser();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: RELOAD };

  const supabase = await createClient();
  const { data, error } = await supabase.from("inspections").delete().eq("id", id.data).select("id");
  if (error || !data?.length) return { error: "Only the person who added it (or the office) can remove it." };

  refresh();
  return { ok: true, message: "Inspection removed." };
}
