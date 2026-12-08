import Link from "next/link";
import { Plus } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/lib/format";
import { QUOTE_STATE } from "@/lib/labels";
import { formatMoney } from "@/lib/rules/money";
import { approvedQuoteTotal } from "@/lib/rules/quotes";
import { createClient } from "@/lib/supabase/server";

/** Staff-only list of a job's quotes. Field users never render this (and RLS would return nothing). */
export async function JobQuotes({ serviceCallId }: { serviceCallId: string }) {
  const supabase = await createClient();
  const { data: quotes } = await supabase
    .from("quotes")
    .select("id, quote_number, status, subtotal_cents, sent_at, approved_at, created_at")
    .eq("service_call_id", serviceCallId)
    .order("seq", { ascending: false });
  const approved = quotes?.filter((q) => q.status === "approved") ?? [];
  const approvedTotal = approvedQuoteTotal(
    approved.map((q) => ({ status: q.status, subtotal: q.subtotal_cents })),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Quotes ({quotes?.length ?? 0})</CardTitle>
        <CardAction>
          <Link href={`/jobs/${serviceCallId}/quotes/new`} className={buttonVariants({ size: "sm" })}>
            <Plus /> New quote
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col divide-y">
        {!quotes?.length && <p className="text-sm text-muted-foreground">No quotes yet.</p>}
        {quotes?.map((q) => (
          <Link
            key={q.id}
            href={`/quotes/${q.id}`}
            className={`flex items-center gap-3 py-2 text-sm first:pt-0 last:pb-0 hover:bg-accent/50 ${q.status === "revised" ? "opacity-60" : ""}`}
          >
            <span className="font-medium">{q.quote_number}</span>
            <StatusBadge status={QUOTE_STATE[q.status]} />
            <span className="min-w-0 flex-1 truncate text-muted-foreground">
              {q.approved_at
                ? `Approved ${formatDate(q.approved_at)}`
                : q.sent_at
                  ? `Sent ${formatDate(q.sent_at)}`
                  : `Started ${formatDate(q.created_at)}`}
            </span>
            <span className="tabular-nums">{formatMoney(q.subtotal_cents)}</span>
          </Link>
        ))}
        {approvedTotal !== null && (
          <div className="flex items-baseline justify-between gap-3 border-t pt-2 text-sm">
            <span className="text-muted-foreground">
              Approved total{approved.length > 1 && ` (${approved.length} quotes)`}
            </span>
            <span className="font-semibold tabular-nums">{formatMoney(approvedTotal)}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
