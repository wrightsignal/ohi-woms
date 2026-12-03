"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type UserFormState = {
  ok?: boolean;
  message?: string;
  error?: string;
};

const userFields = z.object({
  full_name: z.string().trim().min(1, "Enter a name."),
  phone: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v)),
  position: z.enum(["owner", "office", "foreman", "technician"]),
  role: z.enum(["admin", "office", "field"]),
});

const createSchema = userFields.extend({
  email: z.email("Enter a valid email.").trim().toLowerCase(),
});

const updateSchema = userFields.extend({
  id: z.uuid(),
});

function firstError(error: z.ZodError) {
  return error.issues[0]?.message ?? "Check the form and try again.";
}

/** Profile writes go through the user-scoped client, so RLS double-checks the admin. */
export async function createUser(
  _prev: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  await requireRole("admin");

  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { email, ...profile } = parsed.data;

  const admin = createAdminClient();
  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
  });
  if (authError || !created.user) {
    const taken = authError?.message.toLowerCase().includes("already");
    return { error: taken ? "Someone already has that email." : "Couldn't create the login. Try again." };
  }

  const supabase = await createClient();
  const { error: profileError } = await supabase
    .from("profiles")
    .insert({ id: created.user.id, email, ...profile });

  if (profileError) {
    // Don't leave a login with no profile behind.
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: "Couldn't save the user. Try again." };
  }

  refresh();
  return { ok: true, message: `${profile.full_name} added. They can sign in with ${email}.` };
}

export async function updateUser(
  _prev: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  const me = await requireRole("admin");

  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { id, ...changes } = parsed.data;

  if (id === me.id && changes.role !== me.role) {
    return { error: "You can't change your own access level. Ask another admin." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(changes).eq("id", id);
  if (error) {
    return {
      error: error.message.includes("at least one active admin")
        ? "OHI needs at least one active admin."
        : "Couldn't save changes. Try again.",
    };
  }

  refresh();
  return { ok: true, message: "Saved." };
}

/**
 * Turning a user off keeps all their history. Their login is also banned so any
 * session on a phone stops working right away rather than when it next refreshes.
 */
export async function setUserActive(
  _prev: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  const me = await requireRole("admin");

  const parsed = z
    .object({ id: z.uuid(), active: z.enum(["true", "false"]) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Something went wrong. Reload and try again." };
  const id = parsed.data.id;
  const active = parsed.data.active === "true";

  if (id === me.id && !active) {
    return { error: "You can't turn off your own account." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ active }).eq("id", id);
  if (error) {
    return {
      error: error.message.includes("at least one active admin")
        ? "OHI needs at least one active admin."
        : "Couldn't update the user. Try again.",
    };
  }

  const admin = createAdminClient();
  const { error: banError } = await admin.auth.admin.updateUserById(id, {
    ban_duration: active ? "none" : "876000h", // ~100 years
  });
  if (banError) {
    // The profile change already blocks all data access through RLS.
    console.error("Failed to update auth ban for user", id, banError.message);
  }

  refresh();
  return { ok: true, message: active ? "User turned back on." : "User turned off." };
}
