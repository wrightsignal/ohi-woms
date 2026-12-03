import { z } from "zod";
import { optionalText } from "@/lib/forms";

/** Site fields, optionally prefixed (e.g. "site_") when they share a form with other fields. */
export const siteFields = (prefix = "") =>
  z
    .object({
      [`${prefix}name`]: optionalText,
      [`${prefix}address_line1`]: optionalText,
      [`${prefix}address_line2`]: optionalText,
      [`${prefix}city`]: optionalText,
      [`${prefix}state`]: optionalText,
      [`${prefix}zip`]: optionalText,
      [`${prefix}notes`]: optionalText,
    })
    .transform((v) => ({
      name: v[`${prefix}name`] as string | null,
      address_line1: v[`${prefix}address_line1`] as string | null,
      address_line2: v[`${prefix}address_line2`] as string | null,
      city: v[`${prefix}city`] as string | null,
      state: ((v[`${prefix}state`] as string | null) ?? "OH").toUpperCase(),
      zip: v[`${prefix}zip`] as string | null,
      notes: v[`${prefix}notes`] as string | null,
    }));

export type SiteInput = z.output<ReturnType<typeof siteFields>>;

/** Checks a site has what's needed to drive to it. Returns an error message or null. */
export function siteProblem(site: SiteInput): string | null {
  if (!site.address_line1) return "Enter the site's street address.";
  if (!site.city) return "Enter the site's city.";
  return null;
}
