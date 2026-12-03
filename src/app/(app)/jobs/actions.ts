"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser, requireRole } from "@/lib/auth";
import {
  checkbox,
  firstError,
  formObject,
  optionalEmail,
  optionalId,
  optionalText,
  requiredText,
  type ActionState,
} from "@/lib/forms";
import { siteFields, siteProblem } from "@/lib/site-schema";
import { createClient } from "@/lib/supabase/server";
import { parseVisit, wantsVisit, type VisitInput } from "@/lib/visit-schema";

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function insertVisit(supabase: Supabase, serviceCallId: string, visit: VisitInput) {
  const { helper_ids, ...row } = visit;
  const { data, error } = await supabase
    .from("visits")
    .insert({ ...row, service_call_id: serviceCallId })
    .select("id")
    .single();
  if (error) return error;
  if (helper_ids.length > 0) {
    const { error: helperError } = await supabase
      .from("visit_helpers")
      .insert(helper_ids.map((user_id) => ({ visit_id: data.id, user_id })));
    if (helperError) return helperError;
  }
  return null;
}

const createSchema = z.object({
  customer_mode: z.enum(["existing", "new"]),
  customer_id: optionalId,
  new_customer_name: optionalText,
  new_customer_phone: optionalText,
  new_customer_email: optionalEmail,
  site_mode: z.enum(["existing", "new"]),
  site_id: optionalId,
  issue_description: requiredText("Describe the issue."),
  details: optionalText,
  onsite_contact_name: optionalText,
  onsite_contact_phone: optionalText,
  onsite_contact_email: optionalEmail,
  lead_tech_id: optionalId,
  opportunity_id: optionalId,
});

/**
 * New service call. Can create the customer and site on the way, and schedule the
 * first visit, so the office does it all from one screen.
 */
export async function createServiceCall(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin", "office");
  const data = formObject(formData);
  const parsed = createSchema.safeParse(data);
  if (!parsed.success) return { error: firstError(parsed.error) };
  const input = parsed.data;

  // Validate everything before writing anything.
  if (input.customer_mode === "existing" && !input.customer_id) return { error: "Pick a customer." };
  if (input.customer_mode === "new" && !input.new_customer_name) return { error: "Enter the new customer's name." };
  if (input.customer_mode === "new" && input.site_mode === "existing") return { error: "Add the site for the new customer." };

  const newSite = siteFields("site_").parse(data);
  if (input.site_mode === "existing" && !input.site_id) return { error: "Pick a site." };
  if (input.site_mode === "new") {
    const problem = siteProblem(newSite);
    if (problem) return { error: problem };
  }

  let visit: VisitInput | null = null;
  if (wantsVisit(formData)) {
    const result = parseVisit(formData);
    if ("error" in result) return { error: result.error };
    visit = result.visit;
  }

  const supabase = await createClient();

  let customerId = input.customer_id;
  if (input.customer_mode === "new") {
    const { data: customer, error } = await supabase
      .from("customers")
      .insert({ name: input.new_customer_name!, phone: input.new_customer_phone, email: input.new_customer_email })
      .select("id")
      .single();
    if (error) return { error: "Couldn't save the new customer. Try again." };
    customerId = customer.id;
  }

  let siteId = input.site_id;
  if (input.site_mode === "new") {
    const { data: site, error } = await supabase
      .from("sites")
      .insert({ ...newSite, address_line1: newSite.address_line1!, city: newSite.city!, customer_id: customerId! })
      .select("id")
      .single();
    if (error) return { error: "Couldn't save the new site. Try again." };
    siteId = site.id;
  } else {
    const { data: site } = await supabase.from("sites").select("customer_id").eq("id", siteId!).maybeSingle();
    if (site?.customer_id !== customerId) return { error: "That site belongs to a different customer." };
  }

  const leadTechId = input.lead_tech_id ?? visit?.lead_tech_id ?? null;
  const { data: job, error: jobError } = await supabase
    .from("service_calls")
    .insert({
      customer_id: customerId!,
      site_id: siteId!,
      issue_description: input.issue_description,
      details: input.details,
      onsite_contact_name: input.onsite_contact_name,
      onsite_contact_phone: input.onsite_contact_phone,
      onsite_contact_email: input.onsite_contact_email,
      lead_tech_id: leadTechId,
      opportunity_id: input.opportunity_id,
    })
    .select("id, job_number")
    .single();
  if (jobError) return { error: "Couldn't create the service call. Try again." };

  if (visit) {
    const visitError = await insertVisit(supabase, job.id, visit);
    if (visitError) redirect(`/jobs/${job.id}?visit=failed`);
  }

  if (input.opportunity_id) {
    await supabase
      .from("opportunities")
      .update({
        status: "approved",
        converted_at: new Date().toISOString(),
        converted_service_call_id: job.id,
        customer_id: customerId,
        site_id: siteId,
      })
      .eq("id", input.opportunity_id);
  }

  redirect(`/jobs/${job.id}?created=1`);
}

// Editing --------------------------------------------------------------------------------

const staffEditSchema = z.object({
  id: z.uuid(),
  issue_description: requiredText("Describe the issue."),
  details: optionalText,
  onsite_contact_name: optionalText,
  onsite_contact_phone: optionalText,
  onsite_contact_email: optionalEmail,
  lead_tech_id: optionalId,
  completion_status: z.enum(["open", "in_progress", "on_hold", "complete"]),
  quote_status: z.enum(["no_quote", "quote_needed", "quote_in_draft", "quote_approved"]),
  invoicing_status: z.enum(["not_invoiced", "ready_to_invoice", "partially_invoiced", "fully_invoiced"]),
});

/** Office edit of a service call's details and statuses. */
export async function updateServiceCall(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin", "office");
  const parsed = staffEditSchema.safeParse(formObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { id, ...changes } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("service_calls").update(changes).eq("id", id);
  if (error) return { error: "Couldn't save changes. Try again." };

  refresh();
  return { ok: true, message: "Service call saved." };
}

const fieldEditSchema = z.object({
  id: z.uuid(),
  details: optionalText,
  onsite_contact_name: optionalText,
  onsite_contact_phone: optionalText,
  onsite_contact_email: optionalEmail,
});

/** Field edit: notes and on-site contact. The database blocks anything else. */
export async function updateServiceCallFieldNotes(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentUser();
  const parsed = fieldEditSchema.safeParse(formObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { id, ...changes } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("service_calls").update(changes).eq("id", id);
  if (error) return { error: "Couldn't save changes. Try again." };

  refresh();
  return { ok: true, message: "Saved." };
}

/** Quick status change from the job page (field or office). */
export async function setCompletionStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentUser();
  const parsed = z
    .object({ id: z.uuid(), completion_status: z.enum(["open", "in_progress", "on_hold", "complete"]) })
    .safeParse(formObject(formData));
  if (!parsed.success) return { error: "Something went wrong. Reload and try again." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("service_calls")
    .update({ completion_status: parsed.data.completion_status })
    .eq("id", parsed.data.id)
    .select("id");
  if (error || data.length === 0) return { error: "Couldn't update the status. Try again." };

  refresh();
  return { ok: true, message: "Status updated." };
}

/** A tech on site says this needs a quote. */
export async function markQuoteNeeded(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentUser();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Something went wrong. Reload and try again." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("service_calls")
    .update({ quote_status: "quote_needed" })
    .eq("id", id.data)
    .eq("quote_status", "no_quote")
    .select("id");
  if (error || data.length === 0) return { error: "Couldn't mark Quote Needed. Try again." };

  refresh();
  return { ok: true, message: "The office will see this needs a quote." };
}

/** Flag or unflag a job for attention, with an optional reason. */
export async function setFlag(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentUser();
  const parsed = z
    .object({ id: z.uuid(), flagged: checkbox, flag_reason: optionalText })
    .safeParse(formObject(formData));
  if (!parsed.success) return { error: "Something went wrong. Reload and try again." };
  const { id, flagged, flag_reason } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("service_calls")
    .update({ flagged, flag_reason: flagged ? flag_reason : null })
    .eq("id", id)
    .select("id");
  if (error || data.length === 0) return { error: "Couldn't update the flag. Try again." };

  refresh();
  return { ok: true, message: flagged ? "Flagged for attention." : "Flag cleared." };
}

// Visits -----------------------------------------------------------------------------------

/** Schedule a visit (dispatch). Also makes the visit's lead the job's tech if it has none. */
export async function addVisit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin", "office");
  const id = z.uuid().safeParse(formData.get("service_call_id"));
  if (!id.success) return { error: "Something went wrong. Reload and try again." };
  const result = parseVisit(formData);
  if ("error" in result) return { error: result.error };

  const supabase = await createClient();
  const error = await insertVisit(supabase, id.data, result.visit);
  if (error) return { error: "Couldn't schedule the visit. Try again." };

  await supabase
    .from("service_calls")
    .update({ lead_tech_id: result.visit.lead_tech_id })
    .eq("id", id.data)
    .is("lead_tech_id", null);

  refresh();
  return { ok: true, message: "Visit scheduled." };
}

export async function updateVisit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin", "office");
  const id = z.uuid().safeParse(formData.get("visit_id"));
  if (!id.success) return { error: "Something went wrong. Reload and try again." };
  const result = parseVisit(formData);
  if ("error" in result) return { error: result.error };
  const { helper_ids, ...row } = result.visit;

  const supabase = await createClient();
  const { error } = await supabase.from("visits").update(row).eq("id", id.data);
  if (error) return { error: "Couldn't save the visit. Try again." };

  // Replace the helper list.
  await supabase.from("visit_helpers").delete().eq("visit_id", id.data);
  if (helper_ids.length > 0) {
    await supabase.from("visit_helpers").insert(helper_ids.map((user_id) => ({ visit_id: id.data, user_id })));
  }

  refresh();
  return { ok: true, message: "Visit saved." };
}

export async function deleteVisit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin", "office");
  const id = z.uuid().safeParse(formData.get("visit_id"));
  if (!id.success) return { error: "Something went wrong. Reload and try again." };

  const supabase = await createClient();
  const { error } = await supabase.from("visits").delete().eq("id", id.data);
  if (error) return { error: "Couldn't remove the visit. Try again." };

  refresh();
  return { ok: true, message: "Visit removed." };
}
