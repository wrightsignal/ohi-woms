/**
 * Creates the first admin (nobody can add users until an admin exists).
 *
 *   npm run create-admin -- "Full Name" email@example.com
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY from .env.local.
 * After this, add everyone else from the Users page in the app.
 */
import { createClient } from "@supabase/supabase-js";

const [fullName, rawEmail] = process.argv.slice(2);
if (!fullName || !rawEmail) {
  console.error('Usage: npm run create-admin -- "Full Name" email@example.com');
  process.exit(1);
}
const email = rawEmail.trim().toLowerCase();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(url, secret, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: existing } = await supabase
  .from("profiles")
  .select("id")
  .eq("email", email)
  .maybeSingle();
if (existing) {
  console.log(`${email} already has a profile. Nothing to do.`);
  process.exit(0);
}

const { data: created, error: authError } = await supabase.auth.admin.createUser({
  email,
  email_confirm: true,
});
if (authError || !created.user) {
  console.error("Could not create the login:", authError?.message);
  process.exit(1);
}

const { error: profileError } = await supabase.from("profiles").insert({
  id: created.user.id,
  email,
  full_name: fullName,
  position: "owner",
  role: "admin",
});
if (profileError) {
  await supabase.auth.admin.deleteUser(created.user.id);
  console.error("Could not create the profile:", profileError.message);
  process.exit(1);
}

console.log(`Admin created: ${fullName} <${email}>. Sign in at /login with that email.`);
