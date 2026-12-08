import type { Metadata } from "next";
import { PageHeader } from "@/components/page/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { formatDate, formatTime } from "@/lib/format";
import { qboConfigured } from "@/lib/qbo/config";
import { getConnectionStatus } from "@/lib/qbo/connection";
import { DisconnectButton, TestConnectionButton } from "./qbo-controls";

export const metadata: Metadata = { title: "QuickBooks" };

const CALLBACK_ERRORS: Record<string, string> = {
  denied: "The connection was cancelled in QuickBooks. Nothing changed.",
  state: "That sign-in link expired or didn't start here. Click Connect again.",
  callback: "QuickBooks sent back an incomplete answer. Click Connect again.",
  exchange: "QuickBooks didn't accept the sign-in. Check the app's keys and redirect URI, then try again.",
  config: "QuickBooks isn't set up on the server yet (see below).",
};

const when = (iso: string) => `${formatDate(iso)} ${formatTime(iso)}`;

export default async function QuickBooksPage({ searchParams }: PageProps<"/admin/quickbooks">) {
  await requireRole("admin");
  const { connected, error } = await searchParams;
  const status = await getConnectionStatus();
  const configured = qboConfigured();
  const environment = process.env.QBO_ENVIRONMENT === "production" ? "production" : "sandbox";

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader title="QuickBooks" description="The QuickBooks Online company that quotes and invoices sync with." />

      {connected === "1" && (
        <p className="rounded-md border border-emerald-600/30 bg-emerald-50 p-3 text-sm text-emerald-900">
          QuickBooks is connected.
        </p>
      )}
      {typeof error === "string" && CALLBACK_ERRORS[error] && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {CALLBACK_ERRORS[error]}
        </p>
      )}

      {!configured ? (
        <Card>
          <CardHeader>
            <CardTitle>Not set up</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <p>
              Add <code>QBO_CLIENT_ID</code>, <code>QBO_CLIENT_SECRET</code> and <code>QBO_TOKEN_KEY</code> to the
              server&apos;s environment (<code>.env.local</code> locally), then reload this page. See the README for how
              to make the token key.
            </p>
          </CardContent>
        </Card>
      ) : status.connected ? (
        <Card>
          <CardHeader>
            <CardTitle>{status.companyName ?? "Connected company"}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {status.lastError && (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                {status.lastError}
              </p>
            )}
            {status.environment !== environment && (
              <p className="rounded-md border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-900">
                This connection is to the QuickBooks {status.environment} company, but the app is set to {environment}.
                Reconnect.
              </p>
            )}
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted-foreground">Environment</dt>
              <dd className="capitalize">{status.environment}</dd>
              <dt className="text-muted-foreground">Company ID</dt>
              <dd className="font-mono">{status.realmId}</dd>
              <dt className="text-muted-foreground">Connected</dt>
              <dd>
                {when(status.connectedAt)}
                {status.connectedBy && ` by ${status.connectedBy}`}
                {status.intuitEmail && ` (${status.intuitEmail})`}
              </dd>
              <dt className="text-muted-foreground">Access token</dt>
              <dd>Renews automatically · current one good until {when(status.accessExpiresAt)}</dd>
              {status.refreshExpiresAt && (
                <>
                  <dt className="text-muted-foreground">Sign-in good until</dt>
                  <dd>{formatDate(status.refreshExpiresAt)} (updated each time it renews)</dd>
                </>
              )}
            </dl>
            <div className="flex flex-wrap items-start gap-2">
              <TestConnectionButton />
              <a href="/api/qbo/connect" className={buttonVariants({ variant: "outline" })}>
                Reconnect
              </a>
              <div className="ml-auto">
                <DisconnectButton />
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Not connected</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <p>
              Connect OHI&apos;s QuickBooks Online company ({environment}). You&apos;ll sign in to Intuit, pick the
              company and approve access, then come back here.
            </p>
            <div>
              <a href="/api/qbo/connect" className={buttonVariants()}>
                Connect QuickBooks
              </a>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
