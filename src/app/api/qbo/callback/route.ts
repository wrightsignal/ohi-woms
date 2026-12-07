import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { QBO_STATE_COOKIE, qboConfig } from "@/lib/qbo/config";
import { saveConnection } from "@/lib/qbo/connection";
import { exchangeCode, fetchCompanyName, fetchIntuitEmail, isRealmId, QboError } from "@/lib/qbo/oauth";

function sameState(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Step 2: Intuit sends the admin back here with ?code=&realmId=&state= (or ?error=).
 * Check the state, trade the code for tokens, and save the connection.
 */
export async function GET(request: NextRequest) {
  const user = await requireRole("admin");
  const params = request.nextUrl.searchParams;

  const done = (result: string) => {
    const response = NextResponse.redirect(new URL(`/admin/quickbooks?${result}`, request.url));
    response.cookies.delete({ name: QBO_STATE_COOKIE, path: "/api/qbo" });
    return response;
  };

  if (params.get("error")) return done("error=denied");
  if (!sameState(params.get("state"), request.cookies.get(QBO_STATE_COOKIE)?.value)) return done("error=state");

  const code = params.get("code");
  const realmId = params.get("realmId");
  if (!code || !isRealmId(realmId)) return done("error=callback");

  try {
    const config = qboConfig();
    const tokens = await exchangeCode(config, code);
    // Nice to have; the connection works without them.
    const [companyName, intuitEmail] = await Promise.all([
      fetchCompanyName(config, tokens.accessToken, realmId).catch(() => null),
      fetchIntuitEmail(config, tokens.accessToken),
    ]);
    await saveConnection({ userId: user.id, config, realmId, tokens, companyName, intuitEmail });
  } catch (error) {
    console.error(
      "QuickBooks connect failed",
      error instanceof QboError ? { message: error.message, status: error.status, intuitTid: error.intuitTid } : error,
    );
    return done("error=exchange");
  }

  return done("connected=1");
}
