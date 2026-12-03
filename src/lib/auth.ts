import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AppRole, Profile } from "@/lib/database.types";

/**
 * Data-access layer for "who is signed in". Every page, Server Action and Route
 * Handler should go through these helpers rather than trusting the proxy or the client.
 */

export type CurrentUser = Pick<
  Profile,
  "id" | "full_name" | "email" | "position" | "role"
>;

/** The signed-in, active user. Redirects to /login otherwise. Deduped per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  // RLS returns no row for a deactivated user, so a missing profile means "not allowed in".
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, position, role, active")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || !profile.active) redirect("/auth/signout?reason=inactive");

  return {
    id: profile.id,
    full_name: profile.full_name,
    email: profile.email,
    position: profile.position,
    role: profile.role,
  };
});

/** The signed-in user, if their role is allowed. Otherwise sends them home. */
export async function requireRole(...roles: AppRole[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!roles.includes(user.role)) redirect("/");
  return user;
}

export const isStaff = (role: AppRole) => role === "admin" || role === "office";
