"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import type { ActionState } from "@/lib/forms";
import { QboConfigError } from "@/lib/qbo/config";
import { disconnect, withQbo } from "@/lib/qbo/connection";
import { fetchCompanyName, QboError } from "@/lib/qbo/oauth";
import { createClient } from "@/lib/supabase/server";

/** Calls QuickBooks (company info), refreshing the token if needed. */
export async function testQboConnection(): Promise<ActionState> {
  await requireRole("admin");
  try {
    const name = await withQbo(({ config, accessToken, realmId }) =>
      fetchCompanyName(config, accessToken, realmId),
    );
    if (name) {
      const supabase = await createClient();
      await supabase.from("qbo_connection").update({ company_name: name }).eq("id", true);
    }
    refresh();
    return { ok: true, message: `Connected to ${name ?? "QuickBooks"}.` };
  } catch (error) {
    refresh();
    if (error instanceof QboConfigError) return { error: error.message };
    if (error instanceof QboError) {
      console.error("QuickBooks test failed", { message: error.message, status: error.status, intuitTid: error.intuitTid });
      return {
        error: error.needsReconnect ? "QuickBooks refused the saved sign-in. Reconnect to fix it." : error.message,
      };
    }
    throw error;
  }
}

export async function disconnectQbo(): Promise<ActionState> {
  await requireRole("admin");
  try {
    const { revoked } = await disconnect();
    refresh();
    return {
      ok: true,
      message: revoked
        ? "QuickBooks disconnected."
        : "Disconnected here. QuickBooks didn't confirm, so also remove the app under Apps in QuickBooks if it's still listed.",
    };
  } catch {
    return { error: "Couldn't disconnect. Try again." };
  }
}
