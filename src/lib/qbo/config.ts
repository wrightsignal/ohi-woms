/**
 * QuickBooks Online settings. Endpoints come from Intuit's OpenID discovery documents
 * (developer.api.intuit.com/.well-known/openid_sandbox_configuration and
 * .../openid_configuration) and Intuit's official Node client (intuit/oauth-jsclient).
 * Secrets come only from environment variables.
 */

export type QboEnvironment = "sandbox" | "production";

export const QBO_AUTHORIZE_URL = "https://appcenter.intuit.com/connect/oauth2";
export const QBO_TOKEN_URL = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
export const QBO_REVOKE_URL = "https://developer.api.intuit.com/v2/oauth2/tokens/revoke";

/** Holds the OAuth state between /api/qbo/connect and /api/qbo/callback. */
export const QBO_STATE_COOKIE = "qbo_oauth_state";

const API_BASE: Record<QboEnvironment, string> = {
  sandbox: "https://sandbox-quickbooks.api.intuit.com",
  production: "https://quickbooks.api.intuit.com",
};

const USERINFO_URL: Record<QboEnvironment, string> = {
  sandbox: "https://sandbox-accounts.platform.intuit.com/v1/openid_connect/userinfo",
  production: "https://accounts.platform.intuit.com/v1/openid_connect/userinfo",
};

/**
 * Accounting for the books; openid + email only to record which Intuit user connected.
 * (No Payments scope: payments come back through QBO invoices.)
 */
export const QBO_SCOPES = ["com.intuit.quickbooks.accounting", "openid", "email"];

export type QboConfig = {
  clientId: string;
  clientSecret: string;
  environment: QboEnvironment;
  redirectUri: string;
  apiBase: string;
  userinfoUrl: string;
};

export class QboConfigError extends Error {}

/** Reads the QuickBooks settings from the environment. Throws a readable error if any are missing. */
export function qboConfig(env: Record<string, string | undefined> = process.env): QboConfig {
  const missing = ["QBO_CLIENT_ID", "QBO_CLIENT_SECRET", "QBO_TOKEN_KEY"].filter((k) => !env[k]);
  if (missing.length) throw new QboConfigError(`QuickBooks isn't set up: missing ${missing.join(", ")}.`);

  const environment = (env.QBO_ENVIRONMENT ?? "sandbox") as QboEnvironment;
  if (environment !== "sandbox" && environment !== "production") {
    throw new QboConfigError('QBO_ENVIRONMENT must be "sandbox" or "production".');
  }

  const appUrl = (env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return {
    clientId: env.QBO_CLIENT_ID!,
    clientSecret: env.QBO_CLIENT_SECRET!,
    environment,
    redirectUri: env.QBO_REDIRECT_URI || `${appUrl}/api/qbo/callback`,
    apiBase: API_BASE[environment],
    userinfoUrl: USERINFO_URL[environment],
  };
}

/** True when the QuickBooks environment variables are present. */
export function qboConfigured(env: Record<string, string | undefined> = process.env): boolean {
  try {
    qboConfig(env);
    return true;
  } catch {
    return false;
  }
}
