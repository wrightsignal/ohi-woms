import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function signOut(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const reason = request.nextUrl.searchParams.get("reason");
  const target = reason === "inactive" ? "/login?reason=inactive" : "/login";
  return NextResponse.redirect(new URL(target, request.url), { status: 303 });
}

/** The "Sign out" button posts here. */
export const POST = signOut;

/** The data-access layer redirects here when a deactivated user's session is still alive. */
export const GET = signOut;
