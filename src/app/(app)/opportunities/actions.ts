"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import {
  firstError,
  formObject,
  optionalEmail,
  optionalId,
  optionalMoney,
  optionalText,
  requiredText,
  type ActionState,
} from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const opportunitySchema = z.object({
  id: optionalId,
  customer_id: optionalId,
  customer_name: optionalText,
  contact_name: optionalText,
  contact_phone: optionalText,
  contact_email: optionalEmail,
  job_address: optionalText,
  description: requiredText("Describe the work."),
  estimated_value: optionalMoney,
  lead_source: optionalText,
  received_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the date it came in."),
  status: z.enum(["new", "quoted", "approved", "lost"]),
});

/** Add a lead, or edit one when the form includes its id. */
export async function saveOpportunity(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin", "office");
  const parsed = opportunitySchema.safeParse(formObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { id, estimated_value, customer_id, customer_name, ...rest } = parsed.data;

  const supabase = await createClient();

  // Linked to a saved customer: keep its name in sync. Otherwise a typed name is required.
  let name = customer_name;
  if (customer_id) {
    const { data: customer } = await supabase.from("customers").select("name").eq("id", customer_id).maybeSingle();
    if (!customer) return { error: "That customer no longer exists." };
    name = customer.name;
  }
  if (!name) return { error: "Enter the customer or GC name, or pick a saved customer." };

  const row = { ...rest, customer_id, customer_name: name, estimated_value_cents: estimated_value };
  const { error } = id
    ? await supabase.from("opportunities").update(row).eq("id", id)
    : await supabase.from("opportunities").insert(row);
  if (error) return { error: "Couldn't save the opportunity. Try again." };

  refresh();
  return { ok: true, message: id ? "Opportunity saved." : "Opportunity added." };
}

/** Quick status change from the list. */
export async function setOpportunityStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin", "office");
  const parsed = z
    .object({ id: z.uuid(), status: z.enum(["new", "quoted", "approved", "lost"]) })
    .safeParse(formObject(formData));
  if (!parsed.success) return { error: "Something went wrong. Reload and try again." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("opportunities")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id);
  if (error) return { error: "Couldn't update the status. Try again." };

  refresh();
  return { ok: true };
}
