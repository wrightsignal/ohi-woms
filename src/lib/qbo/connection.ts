import "server-only";
import { createClient } from "@/lib/supabase/server";
import { qboConfig, type QboConfig, type QboEnvironment } from "./config";
import { decryptToken, encryptToken } from "./crypto";
import { needsRefresh, QboError, refreshTokens, revokeToken, type TokenSet } from "./oauth";

/**
 * The stored QuickBooks connection: load it, keep its tokens fresh, and run calls with
 * a valid access token. Uses the signed-in user's Supabase client, so RLS applies:
 * staff can use the connection, only admins can connect or disconnect.
 */

const COLUMNS =
  "environment, realm_id, company_name, access_token_enc, refresh_token_enc, access_expires_at, refresh_expires_at, connected_at, connected_by_intuit_email, last_refreshed_at, last_error, updated_at, connector:profiles(full_name)";

export type ConnectionStatus =
  | { connected: false }
  | {
      connected: true;
      environment: QboEnvironment;
      realmId: string;
      companyName: string | null;
      connectedAt: string;
      connectedBy: string | null;
      intuitEmail: string | null;
      accessExpiresAt: string;
      refreshExpiresAt: string | null;
      lastRefreshedAt: string | null;
      lastError: string | null;
    };

async function loadRow() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("qbo_connection").select(COLUMNS).maybeSingle();
  if (error) throw new Error("Couldn't load the QuickBooks connection.");
  return data;
}

/** What the admin page shows. Never includes tokens. */
export async function getConnectionStatus(): Promise<ConnectionStatus> {
  const row = await loadRow();
  if (!row) return { connected: false };
  return {
    connected: true,
    environment: row.environment as QboEnvironment,
    realmId: row.realm_id,
    companyName: row.company_name,
    connectedAt: row.connected_at,
    connectedBy: row.connector?.full_name ?? null,
    intuitEmail: row.connected_by_intuit_email,
    accessExpiresAt: row.access_expires_at,
    refreshExpiresAt: row.refresh_expires_at,
    lastRefreshedAt: row.last_refreshed_at,
    lastError: row.last_error,
  };
}

/** Admin only (RLS): store a new connection, replacing any old one. */
export async function saveConnection(input: {
  userId: string;
  config: QboConfig;
  realmId: string;
  tokens: TokenSet;
  companyName: string | null;
  intuitEmail: string | null;
}): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("qbo_connection").upsert(
    {
      id: true,
      environment: input.config.environment,
      realm_id: input.realmId,
      company_name: input.companyName,
      access_token_enc: encryptToken(input.tokens.accessToken),
      refresh_token_enc: encryptToken(input.tokens.refreshToken),
      access_expires_at: input.tokens.accessExpiresAt.toISOString(),
      refresh_expires_at: input.tokens.refreshExpiresAt?.toISOString() ?? null,
      connected_at: new Date().toISOString(),
      connected_by: input.userId,
      connected_by_intuit_email: input.intuitEmail,
      last_refreshed_at: null,
      last_error: null,
    },
    { onConflict: "id" },
  );
  if (error) {
    console.error("Couldn't save QuickBooks connection", error);
    throw new Error("Couldn't save the QuickBooks connection.");
  }
}

async function recordError(message: string): Promise<void> {
  const supabase = await createClient();
  await supabase.from("qbo_connection").update({ last_error: message }).eq("id", true);
}

type Row = NonNullable<Awaited<ReturnType<typeof loadRow>>>;

/**
 * Refreshes the tokens and saves the new pair. If another request refreshed at the
 * same moment, uses the tokens it saved instead (QuickBooks rotates refresh tokens).
 */
async function refreshRow(config: QboConfig, row: Row): Promise<string> {
  let tokens: TokenSet;
  try {
    tokens = await refreshTokens(config, decryptToken(row.refresh_token_enc));
  } catch (error) {
    if (error instanceof QboError && error.needsReconnect) {
      await recordError("QuickBooks refused the saved sign-in. An admin needs to reconnect.");
    }
    throw error;
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("qbo_connection")
    .update({
      access_token_enc: encryptToken(tokens.accessToken),
      refresh_token_enc: encryptToken(tokens.refreshToken),
      access_expires_at: tokens.accessExpiresAt.toISOString(),
      refresh_expires_at: tokens.refreshExpiresAt?.toISOString() ?? row.refresh_expires_at,
      last_refreshed_at: new Date().toISOString(),
      last_error: null,
    })
    .eq("id", true)
    .eq("updated_at", row.updated_at)
    .select("id");

  if (!data?.length) {
    // Someone else saved first; theirs is the latest pair. Our access token still works too.
    const latest = await loadRow();
    if (latest && latest.updated_at !== row.updated_at) return decryptToken(latest.access_token_enc);
  }
  return tokens.accessToken;
}

export type QboContext = { config: QboConfig; accessToken: string; realmId: string };

/**
 * Runs QuickBooks calls with a valid access token: refreshes it first if it's about to
 * expire, and once more if QuickBooks answers 401 anyway.
 */
export async function withQbo<T>(run: (ctx: QboContext) => Promise<T>): Promise<T> {
  const config = qboConfig();
  const row = await loadRow();
  if (!row) throw new QboError("QuickBooks isn't connected. An admin can connect it under Admin › QuickBooks.", 409);
  if (row.environment !== config.environment) {
    throw new QboError(
      `The saved connection is for the QuickBooks ${row.environment} company, but the app is set to ${config.environment}. Reconnect.`,
      409,
    );
  }

  let accessToken = needsRefresh(new Date(row.access_expires_at))
    ? await refreshRow(config, row)
    : decryptToken(row.access_token_enc);

  try {
    return await run({ config, accessToken, realmId: row.realm_id });
  } catch (error) {
    if (!(error instanceof QboError) || error.status !== 401) throw error;
    const fresh = await loadRow();
    if (!fresh) throw error;
    accessToken = await refreshRow(config, fresh);
    return run({ config, accessToken, realmId: fresh.realm_id });
  }
}

/** Admin only: revoke at Intuit (best effort) and forget the connection. */
export async function disconnect(): Promise<{ revoked: boolean }> {
  const row = await loadRow();
  if (!row) return { revoked: true };

  let revoked = false;
  try {
    await revokeToken(qboConfig(), decryptToken(row.refresh_token_enc));
    revoked = true;
  } catch (error) {
    console.error("QuickBooks revoke failed; removing the connection anyway", error);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("qbo_connection").delete().eq("id", true).select("id");
  if (error || !data?.length) throw new Error("Couldn't remove the QuickBooks connection.");
  return { revoked };
}
