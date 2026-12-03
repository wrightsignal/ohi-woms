"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import {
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

const customerSchema = z.object({
  name: requiredText("Enter the customer's name."),
  phone: optionalText,
  email: optionalEmail,
  billing_address: optionalText,
  notes: optionalText,
});

export async function createCustomer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin", "office");
  const data = formObject(formData);

  const customer = customerSchema.safeParse(data);
  if (!customer.success) return { error: firstError(customer.error) };

  const site = siteFields("site_").parse(data);
  const wantsSite = Boolean(site.address_line1 || site.city);
  if (wantsSite) {
    const problem = siteProblem(site);
    if (problem) return { error: problem };
  }

  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from("customers")
    .insert(customer.data)
    .select("id")
    .single();
  if (error) return { error: "Couldn't save the customer. Try again." };

  if (wantsSite) {
    const { error: siteError } = await supabase.from("sites").insert({
      ...site,
      address_line1: site.address_line1!,
      city: site.city!,
      customer_id: created.id,
    });
    if (siteError) {
      // The customer saved; send them to it so they can add the site there.
      redirect(`/customers/${created.id}?site=failed`);
    }
  }

  redirect(`/customers/${created.id}`);
}

export async function updateCustomer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin", "office");
  const parsed = customerSchema.extend({ id: z.uuid() }).safeParse(formObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { id, ...changes } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("customers").update(changes).eq("id", id);
  if (error) return { error: "Couldn't save changes. Try again." };

  refresh();
  return { ok: true, message: "Customer saved." };
}

/** Adds a site, or edits one when the form includes its id. */
export async function saveSite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin", "office");
  const data = formObject(formData);
  const ids = z.object({ id: optionalId, customer_id: z.uuid() }).safeParse(data);
  if (!ids.success) return { error: "Something went wrong. Reload and try again." };

  const site = siteFields().parse(data);
  const problem = siteProblem(site);
  if (problem) return { error: problem };
  const row = { ...site, address_line1: site.address_line1!, city: site.city! };

  const supabase = await createClient();
  const { data: saved, error } = ids.data.id
    ? await supabase.from("sites").update(row).eq("id", ids.data.id).select("id").single()
    : await supabase
        .from("sites")
        .insert({ ...row, customer_id: ids.data.customer_id })
        .select("id")
        .single();
  if (error) return { error: "Couldn't save the site. Try again." };

  refresh();
  return { ok: true, message: "Site saved.", id: saved.id };
}

export async function deleteSite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin", "office");
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Something went wrong. Reload and try again." };

  const supabase = await createClient();
  const { error } = await supabase.from("sites").delete().eq("id", id.data);
  if (error) {
    return {
      error:
        error.code === "23503"
          ? "This site has jobs or leads on it, so it can't be removed."
          : "Couldn't remove the site. Try again.",
    };
  }
  refresh();
  return { ok: true, message: "Site removed." };
}

const contactSchema = z.object({
  id: optionalId,
  customer_id: z.uuid(),
  site_id: optionalId,
  name: requiredText("Enter the contact's name."),
  title: optionalText,
  phone: optionalText,
  email: optionalEmail,
  notes: optionalText,
});

export async function saveContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin", "office");
  const parsed = contactSchema.safeParse(formObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { id, ...row } = parsed.data;

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("contacts").update(row).eq("id", id)
    : await supabase.from("contacts").insert(row);
  if (error) return { error: "Couldn't save the contact. Try again." };

  refresh();
  return { ok: true, message: "Contact saved." };
}

export async function deleteContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin", "office");
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Something went wrong. Reload and try again." };

  const supabase = await createClient();
  const { error } = await supabase.from("contacts").delete().eq("id", id.data);
  if (error) return { error: "Couldn't remove the contact. Try again." };

  refresh();
  return { ok: true, message: "Contact removed." };
}
