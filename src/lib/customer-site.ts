import "server-only";
import { z } from "zod";
import { optionalEmail, optionalId, optionalText } from "@/lib/forms";
import { siteFields, siteProblem, type SiteInput } from "@/lib/site-schema";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const pickerSchema = z.object({
  customer_mode: z.enum(["existing", "new"]),
  customer_id: optionalId,
  new_customer_name: optionalText,
  new_customer_phone: optionalText,
  new_customer_email: optionalEmail,
  site_mode: z.enum(["existing", "new"]),
  site_id: optionalId,
});

export type CustomerSiteChoice = z.output<typeof pickerSchema> & { newSite: SiteInput };

/**
 * Reads the CustomerSiteFields part of a form. Returns an error message when
 * something's missing, so callers can check everything before writing anything.
 */
export function parseCustomerSite(data: Record<string, FormDataEntryValue>): CustomerSiteChoice | { error: string } {
  const parsed = pickerSchema.safeParse(data);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Pick a customer and site." };
  const input = parsed.data;

  if (input.customer_mode === "existing" && !input.customer_id) return { error: "Pick a customer." };
  if (input.customer_mode === "new" && !input.new_customer_name) return { error: "Enter the new customer's name." };
  if (input.customer_mode === "new" && input.site_mode === "existing") return { error: "Add the site for the new customer." };

  const newSite = siteFields("site_").parse(data);
  if (input.site_mode === "existing" && !input.site_id) return { error: "Pick a site." };
  if (input.site_mode === "new") {
    const problem = siteProblem(newSite);
    if (problem) return { error: problem };
  }
  return { ...input, newSite };
}

/** Creates the new customer and/or site if asked, and returns their ids. */
export async function saveCustomerSite(
  supabase: Supabase,
  choice: CustomerSiteChoice,
): Promise<{ customerId: string; siteId: string } | { error: string }> {
  let customerId = choice.customer_id;
  if (choice.customer_mode === "new") {
    const { data: customer, error } = await supabase
      .from("customers")
      .insert({ name: choice.new_customer_name!, phone: choice.new_customer_phone, email: choice.new_customer_email })
      .select("id")
      .single();
    if (error) return { error: "Couldn't save the new customer. Try again." };
    customerId = customer.id;
  }

  let siteId = choice.site_id;
  if (choice.site_mode === "new") {
    const site = choice.newSite;
    const { data, error } = await supabase
      .from("sites")
      .insert({ ...site, address_line1: site.address_line1!, city: site.city!, customer_id: customerId! })
      .select("id")
      .single();
    if (error) return { error: "Couldn't save the new site. Try again." };
    siteId = data.id;
  } else {
    const { data: site } = await supabase.from("sites").select("customer_id").eq("id", siteId!).maybeSingle();
    if (site?.customer_id !== customerId) return { error: "That site belongs to a different customer." };
  }

  return { customerId: customerId!, siteId: siteId! };
}
