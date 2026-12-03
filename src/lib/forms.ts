import { z } from "zod";
import { toCents } from "@/lib/rules/money";

/** What every form Server Action returns to its form. */
export type ActionState = {
  ok?: boolean;
  message?: string;
  error?: string;
  /** Id of a record the action created, when the form needs it. */
  id?: string;
};

/** Trimmed text; blank or missing becomes null. */
export const optionalText = z.preprocess(
  (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null),
  z.string().nullable(),
);

/** Trimmed, non-blank text. */
export const requiredText = (message: string) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim() : ""), z.string().min(1, message));

/** Optional email; blank becomes null. */
export const optionalEmail = z.preprocess(
  (v) => (typeof v === "string" && v.trim() !== "" ? v.trim().toLowerCase() : null),
  z.email("Enter a valid email.").nullable(),
);

/** Optional id from a <select>; "" becomes null. */
export const optionalId = z.preprocess(
  (v) => (typeof v === "string" && v !== "" ? v : null),
  z.uuid().nullable(),
);

/** Optional dollar amount typed by a person ("1,250.00"), stored as cents. */
export const optionalMoney = z.preprocess((v) => {
  if (typeof v !== "string" || v.trim() === "") return null;
  return toCents(v) ?? Number.NaN;
}, z.number("Enter a dollar amount.").int().nonnegative("Amount can't be negative.").nullable());

/** A checkbox: present means true. */
export const checkbox = z.preprocess((v) => v === "on" || v === "true", z.boolean());

export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the form and try again.";
}

export function formObject(formData: FormData): Record<string, FormDataEntryValue> {
  return Object.fromEntries(formData);
}
