import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { QBO_STATE_COOKIE, qboConfig, QboConfigError } from "@/lib/qbo/config";
import { authorizeUrl } from "@/lib/qbo/oauth";

/** Step 1: send an admin to Intuit to approve the connection. */
export async function GET(request: Request) {
  await requireRole("admin");

  let config;
  try {
    config = qboConfig();
  } catch (error) {
    if (error instanceof QboConfigError) {
      return NextResponse.redirect(new URL("/admin/quickbooks?error=config", request.url));
    }
    throw error;
  }

  // A random state, checked on the way back, so nobody can trick an admin's browser
  // into connecting a company they didn't choose.
  const state = randomBytes(24).toString("base64url");
  const response = NextResponse.redirect(authorizeUrl(config, state));
  response.cookies.set(QBO_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/qbo",
    maxAge: 10 * 60,
  });
  return response;
}
