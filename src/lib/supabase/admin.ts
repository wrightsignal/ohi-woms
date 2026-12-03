import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

/**
 * Supabase client with the secret key. It bypasses row-level security.
 *
 * Use it ONLY for Auth admin operations (creating, banning, unbanning users) after
 * the caller has been verified as an admin. Read and write app data with the
 * user-scoped client in ./server.ts instead.
 */
export function createAdminClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}
