import { randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { qboConfig, QboConfigError } from "./config";
import { decryptToken, encryptToken } from "./crypto";
import {
  authorizeUrl,
  exchangeCode,
  fetchCompanyName,
  isRealmId,
  needsRefresh,
  parseTokenResponse,
  QboError,
  qboGet,
  refreshTokens,
  revokeToken,
} from "./oauth";

const KEY = randomBytes(32).toString("base64");
const env = {
  QBO_CLIENT_ID: "client-id",
  QBO_CLIENT_SECRET: "client-secret",
  QBO_TOKEN_KEY: KEY,
  APP_URL: "http://localhost:3000/",
};
const config = qboConfig(env);

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

describe("qboConfig", () => {
  it("defaults to the sandbox and the app's callback route", () => {
    expect(config.environment).toBe("sandbox");
    expect(config.redirectUri).toBe("http://localhost:3000/api/qbo/callback");
    expect(config.apiBase).toBe("https://sandbox-quickbooks.api.intuit.com");
    expect(config.userinfoUrl).toBe("https://sandbox-accounts.platform.intuit.com/v1/openid_connect/userinfo");
  });

  it("uses production hosts in production", () => {
    const prod = qboConfig({ ...env, QBO_ENVIRONMENT: "production" });
    expect(prod.apiBase).toBe("https://quickbooks.api.intuit.com");
    expect(prod.userinfoUrl).toBe("https://accounts.platform.intuit.com/v1/openid_connect/userinfo");
  });

  it("names what's missing", () => {
    expect(() => qboConfig({ QBO_CLIENT_ID: "x" })).toThrow(QboConfigError);
    expect(() => qboConfig({ QBO_CLIENT_ID: "x" })).toThrow(/QBO_CLIENT_SECRET, QBO_TOKEN_KEY/);
    expect(() => qboConfig({ ...env, QBO_ENVIRONMENT: "prod" })).toThrow(/sandbox/);
  });
});

describe("token encryption", () => {
  it("round-trips and never stores the plain token", () => {
    const stored = encryptToken("secret-refresh-token", KEY);
    expect(stored).not.toContain("secret-refresh-token");
    expect(stored.startsWith("v1.")).toBe(true);
    expect(decryptToken(stored, KEY)).toBe("secret-refresh-token");
  });

  it("uses a fresh IV each time", () => {
    expect(encryptToken("same", KEY)).not.toBe(encryptToken("same", KEY));
  });

  it("refuses tampered data and wrong keys", () => {
    const stored = encryptToken("token", KEY);
    const parts = stored.split(".");
    parts[3] = Buffer.from("other").toString("base64url");
    expect(() => decryptToken(parts.join("."), KEY)).toThrow();
    expect(() => decryptToken(stored, randomBytes(32).toString("base64"))).toThrow();
    expect(() => encryptToken("x", "short")).toThrow(/32 bytes/);
  });
});

describe("authorizeUrl", () => {
  it("asks for accounting + openid email with the state", () => {
    const url = new URL(authorizeUrl(config, "abc123"));
    expect(url.origin + url.pathname).toBe("https://appcenter.intuit.com/connect/oauth2");
    expect(url.searchParams.get("client_id")).toBe("client-id");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toBe("com.intuit.quickbooks.accounting openid email");
    expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/qbo/callback");
    expect(url.searchParams.get("state")).toBe("abc123");
  });
});

describe("tokens", () => {
  const now = new Date("2026-12-07T12:00:00Z");

  it("turns expires_in into absolute times", () => {
    const t = parseTokenResponse(
      { access_token: "a", refresh_token: "r", expires_in: 3600, x_refresh_token_expires_in: 8726400, token_type: "bearer" },
      now,
    );
    expect(t.accessExpiresAt.toISOString()).toBe("2026-12-07T13:00:00.000Z");
    expect(t.refreshExpiresAt?.toISOString()).toBe(new Date(now.getTime() + 8726400_000).toISOString());
  });

  it("rejects a response without tokens", () => {
    expect(() => parseTokenResponse({ access_token: "a" }, now)).toThrow(QboError);
  });

  it("refreshes five minutes early", () => {
    expect(needsRefresh(new Date("2026-12-07T12:30:00Z"), now)).toBe(false);
    expect(needsRefresh(new Date("2026-12-07T12:04:00Z"), now)).toBe(true);
    expect(needsRefresh(new Date("2026-12-07T11:00:00Z"), now)).toBe(true);
  });

  it("only accepts numeric realm ids", () => {
    expect(isRealmId("9341455555555555")).toBe(true);
    expect(isRealmId("123/../../x")).toBe(false);
    expect(isRealmId(null)).toBe(false);
  });
});

describe("token endpoint calls", () => {
  it("exchanges a code with Basic auth and a form body", async () => {
    const fetchFn = vi.fn(async () => json(200, { access_token: "a", refresh_token: "r", expires_in: 3600 }));
    const tokens = await exchangeCode(config, "the-code", fetchFn as unknown as typeof fetch);
    expect(tokens.accessToken).toBe("a");

    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Basic ${Buffer.from("client-id:client-secret").toString("base64")}`);
    expect(headers["Content-Type"]).toBe("application/x-www-form-urlencoded");
    expect(Object.fromEntries(new URLSearchParams(String(init.body)))).toEqual({
      grant_type: "authorization_code",
      code: "the-code",
      redirect_uri: "http://localhost:3000/api/qbo/callback",
    });
  });

  it("refreshes and returns the new refresh token", async () => {
    const fetchFn = vi.fn(async () => json(200, { access_token: "a2", refresh_token: "r2", expires_in: 3600 }));
    const tokens = await refreshTokens(config, "r1", fetchFn as unknown as typeof fetch);
    expect(tokens.refreshToken).toBe("r2");
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(Object.fromEntries(new URLSearchParams(String(init.body)))).toEqual({
      grant_type: "refresh_token",
      refresh_token: "r1",
    });
  });

  it("reports invalid_grant as needing a reconnect, with the intuit_tid", async () => {
    const fetchFn = vi.fn(async () =>
      json(400, { error: "invalid_grant", error_description: "Token invalid" }, { intuit_tid: "tid-1" }),
    );
    const error = await refreshTokens(config, "r1", fetchFn as unknown as typeof fetch).catch((e) => e);
    expect(error).toBeInstanceOf(QboError);
    expect(error.code).toBe("invalid_grant");
    expect(error.intuitTid).toBe("tid-1");
    expect(error.needsReconnect).toBe(true);
    expect(error.message).toMatch(/Token invalid/);
  });

  it("reports a network failure clearly", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    const error = await exchangeCode(config, "c", fetchFn as unknown as typeof fetch).catch((e) => e);
    expect(error).toBeInstanceOf(QboError);
    expect(error.status).toBe(503);
  });

  it("revokes with a JSON body", async () => {
    const fetchFn = vi.fn(async () => new Response(null, { status: 200 }));
    await revokeToken(config, "r1", fetchFn as unknown as typeof fetch);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://developer.api.intuit.com/v2/oauth2/tokens/revoke");
    expect(JSON.parse(String(init.body))).toEqual({ token: "r1" });
  });
});

describe("Accounting API calls", () => {
  it("reads the company name from companyinfo with a Bearer token", async () => {
    const fetchFn = vi.fn(async () => json(200, { CompanyInfo: { CompanyName: "Sandbox Company_US_1" } }));
    const name = await fetchCompanyName(config, "access", "123", fetchFn as unknown as typeof fetch);
    expect(name).toBe("Sandbox Company_US_1");
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://sandbox-quickbooks.api.intuit.com/v3/company/123/companyinfo/123");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer access");
  });

  it("surfaces QuickBooks fault messages and 401s", async () => {
    const fetchFn = vi.fn(async () =>
      json(401, { Fault: { Error: [{ Message: "message=AuthenticationFailed", Detail: "Token expired" }] } }),
    );
    const error = (await qboGet(config, "old", "123", "companyinfo/123", fetchFn as unknown as typeof fetch).catch(
      (e: unknown) => e,
    )) as QboError;
    expect(error.status).toBe(401);
    expect(error.needsReconnect).toBe(true);
    expect(error.message).toMatch(/Token expired/);
  });

  it("refuses a bad realm id before calling", async () => {
    const fetchFn = vi.fn();
    await expect(qboGet(config, "a", "1/../2", "x", fetchFn as unknown as typeof fetch)).rejects.toThrow(QboError);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
