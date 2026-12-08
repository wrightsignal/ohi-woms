import { QBO_AUTHORIZE_URL, QBO_REVOKE_URL, QBO_SCOPES, QBO_TOKEN_URL, type QboConfig } from "./config";

/**
 * QuickBooks OAuth 2.0 (authorization_code) and API calls, following Intuit's official
 * Node client (intuit/oauth-jsclient). No database here, and `fetch` can be swapped
 * in tests.
 */

type Fetch = typeof fetch;

export type TokenSet = {
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: Date;
  /** From x_refresh_token_expires_in, when QuickBooks sends it. */
  refreshExpiresAt: Date | null;
};

/** A failed QuickBooks call, with what support needs to trace it (intuit_tid). */
export class QboError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** OAuth error code such as invalid_grant, when there is one. */
    readonly code: string | null = null,
    readonly intuitTid: string | null = null,
  ) {
    super(message);
    this.name = "QboError";
  }

  /** The tokens are no good (revoked, expired, or the app was disconnected in QuickBooks). */
  get needsReconnect(): boolean {
    return this.code === "invalid_grant" || this.status === 401;
  }
}

/** Refresh this long before the access token actually expires, to allow for slow calls and clock drift. */
const REFRESH_EARLY_MS = 5 * 60_000;

export function needsRefresh(accessExpiresAt: Date, now: Date = new Date()): boolean {
  return accessExpiresAt.getTime() - now.getTime() <= REFRESH_EARLY_MS;
}

/** QuickBooks company ids (realmId) are numbers; anything else is refused before it goes into a URL. */
export function isRealmId(value: unknown): value is string {
  return typeof value === "string" && /^\d{1,32}$/.test(value);
}

/** Where to send the admin to approve the connection. */
export function authorizeUrl(config: QboConfig, state: string): string {
  const url = new URL(QBO_AUTHORIZE_URL);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", QBO_SCOPES.join(" "));
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("state", state);
  return url.toString();
}

/** The token endpoint's JSON -> tokens with absolute expiry times. */
export function parseTokenResponse(body: unknown, now: Date = new Date()): TokenSet {
  const b = (body ?? {}) as Record<string, unknown>;
  const accessToken = b.access_token;
  const refreshToken = b.refresh_token;
  const expiresIn = Number(b.expires_in);
  if (typeof accessToken !== "string" || typeof refreshToken !== "string" || !Number.isFinite(expiresIn)) {
    throw new QboError("QuickBooks sent back an unexpected token response.", 502);
  }
  const refreshIn = Number(b.x_refresh_token_expires_in);
  return {
    accessToken,
    refreshToken,
    accessExpiresAt: new Date(now.getTime() + expiresIn * 1000),
    refreshExpiresAt: Number.isFinite(refreshIn) ? new Date(now.getTime() + refreshIn * 1000) : null,
  };
}

async function readBody(res: Response): Promise<unknown> {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
}

/** Turns a failed response into a QboError with the most useful message available. */
async function toError(res: Response, fallback: string): Promise<QboError> {
  const body = await readBody(res);
  const tid = res.headers.get("intuit_tid");
  let code: string | null = null;
  let message = fallback;

  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    if (typeof b.error === "string") {
      // OAuth errors: { error, error_description }
      code = b.error;
      message = typeof b.error_description === "string" ? `${fallback} (${b.error}: ${b.error_description})` : `${fallback} (${b.error})`;
    } else {
      // Accounting API errors: { Fault: { Error: [{ Message, Detail }] } }
      const first = ((b.Fault as Record<string, unknown> | undefined)?.Error as Record<string, unknown>[] | undefined)?.[0];
      if (first) message = `${fallback} (${[first.Message, first.Detail].filter(Boolean).join(": ")})`;
    }
  }
  return new QboError(message, res.status, code, tid);
}

function basicAuth(config: QboConfig): string {
  return `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")}`;
}

async function tokenRequest(config: QboConfig, form: Record<string, string>, fetchFn: Fetch, failure: string) {
  let res: Response;
  try {
    res = await fetchFn(QBO_TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: basicAuth(config),
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams(form).toString(),
      cache: "no-store",
    });
  } catch {
    throw new QboError(`${failure} Couldn't reach QuickBooks.`, 503);
  }
  if (!res.ok) throw await toError(res, failure);
  return parseTokenResponse(await readBody(res));
}

/** Step 2: trade the code from the callback for tokens. */
export function exchangeCode(config: QboConfig, code: string, fetchFn: Fetch = fetch): Promise<TokenSet> {
  return tokenRequest(
    config,
    { grant_type: "authorization_code", code, redirect_uri: config.redirectUri },
    fetchFn,
    "QuickBooks didn't accept the sign-in.",
  );
}

/**
 * Step 4: new access token. QuickBooks may also return a NEW refresh token; always store
 * the one from the latest response (older ones stop working 24 hours later).
 */
export function refreshTokens(config: QboConfig, refreshToken: string, fetchFn: Fetch = fetch): Promise<TokenSet> {
  return tokenRequest(
    config,
    { grant_type: "refresh_token", refresh_token: refreshToken },
    fetchFn,
    "Couldn't renew the QuickBooks connection.",
  );
}

/** Disconnect: asks Intuit to revoke the token. */
export async function revokeToken(config: QboConfig, token: string, fetchFn: Fetch = fetch): Promise<void> {
  const res = await fetchFn(QBO_REVOKE_URL, {
    method: "POST",
    headers: { Authorization: basicAuth(config), "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ token }),
    cache: "no-store",
  });
  if (!res.ok) throw await toError(res, "QuickBooks didn't confirm the disconnect.");
}

/** Step 3: an authenticated GET against the Accounting API, e.g. "companyinfo/<realmId>". */
export async function qboGet<T = unknown>(
  config: QboConfig,
  accessToken: string,
  realmId: string,
  path: string,
  fetchFn: Fetch = fetch,
): Promise<T> {
  if (!isRealmId(realmId)) throw new QboError("The QuickBooks company id looks wrong.", 400);
  let res: Response;
  try {
    res = await fetchFn(`${config.apiBase}/v3/company/${realmId}/${path.replace(/^\//, "")}`, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      cache: "no-store",
    });
  } catch {
    throw new QboError("Couldn't reach QuickBooks.", 503);
  }
  if (!res.ok) throw await toError(res, `QuickBooks returned ${res.status}.`);
  return (await readBody(res)) as T;
}

/** The connected company's name, from the companyinfo endpoint. */
export async function fetchCompanyName(
  config: QboConfig,
  accessToken: string,
  realmId: string,
  fetchFn: Fetch = fetch,
): Promise<string | null> {
  const body = await qboGet<{ CompanyInfo?: { CompanyName?: unknown } }>(
    config,
    accessToken,
    realmId,
    `companyinfo/${realmId}`,
    fetchFn,
  );
  const name = body?.CompanyInfo?.CompanyName;
  return typeof name === "string" ? name : null;
}

/** The Intuit user who approved the connection (OpenID userinfo). Null if it can't be read. */
export async function fetchIntuitEmail(config: QboConfig, accessToken: string, fetchFn: Fetch = fetch): Promise<string | null> {
  try {
    const res = await fetchFn(config.userinfoUrl, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const body = (await readBody(res)) as { email?: unknown } | null;
    return typeof body?.email === "string" ? body.email : null;
  } catch {
    return null;
  }
}
