import Link from "next/link";
import { FileText, Pencil, Plus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SheetForm } from "@/components/forms/form-kit";
import { StatusBadge } from "@/components/status-badge";
import { CO_BUCKET } from "@/lib/buckets";
import { formatDate, ohiToday } from "@/lib/format";
import { CHANGE_ORDER_STATUS } from "@/lib/labels";
import { summarizeChangeOrders } from "@/lib/rules/change-orders";
import { formatMoney } from "@/lib/rules/money";
import { buildCostsTable, overUnderBilled, projectPercentComplete } from "@/lib/rules/project-progress";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { CostsForm, FinancialsForm } from "../finance-forms";
import { AddStageForm } from "../project-forms";

function Box({ label, value, tone }: { label: string; value: string; tone?: "red" | "green" }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      <p
        className={cn(
          "mt-1 text-lg font-semibold tabular-nums",
          tone === "red" && "text-red-600",
          tone === "green" && "text-emerald-700",
        )}
      >
        {value}
      </p>
    </div>
  );
}

const pct = (fraction: number | null) => (fraction === null ? "–" : `${Math.round(fraction * 100)}%`);

/** Change Orders and Finance sections of the project page. Office only: render for staff. */
export async function ProjectFinance({ projectId }: { projectId: string }) {
  const supabase = await createClient();
  const [{ data: fin }, { data: stages }, { data: cos }] = await Promise.all([
    supabase.from("project_financials").select("*").eq("project_id", projectId).maybeSingle(),
    supabase
      .from("stages")
      .select("id, name, status, percent_complete, stage_budgets(budget_cents, actual_cents)")
      .eq("project_id", projectId)
      .order("position"),
    supabase
      .from("change_orders")
      .select("id, co_number, description, gc_co_number, amount_cents, cost_cents, due_date, status, file_path, file_name")
      .eq("project_id", projectId)
      .order("seq"),
  ]);
  if (!stages || !cos) throw new Error("Couldn't load the project's finances.");

  const today = ohiToday();
  const financials = {
    original_contract_cents: fin?.original_contract_cents ?? 0,
    billed_to_date_cents: fin?.billed_to_date_cents ?? 0,
    open_ar_cents: fin?.open_ar_cents ?? 0,
  };
  const coActual = fin?.co_actual_cost_cents ?? 0;

  const summary = summarizeChangeOrders(
    financials.original_contract_cents,
    cos.map((c) => ({ status: c.status, amount: c.amount_cents, dueDate: c.due_date })),
    today,
  );
  const stageCosts = stages.map((s) => ({
    id: s.id,
    name: s.name,
    budget_cents: s.stage_budgets?.budget_cents ?? 0,
    actual_cents: s.stage_budgets?.actual_cents ?? 0,
  }));
  const costs = buildCostsTable(
    stageCosts.map((s) => ({ name: s.name, budget: s.budget_cents, actual: s.actual_cents })),
    summary.approved,
    coActual,
  );
  const percent = projectPercentComplete(
    stages.map((s) => ({ status: s.status, percentComplete: s.percent_complete, budget: s.stage_budgets?.budget_cents ?? 0 })),
  );
  const overUnder = overUnderBilled(financials.billed_to_date_cents, percent, summary.revisedContract);

  const paths = cos.flatMap((c) => (c.file_path ? [c.file_path] : []));
  const { data: signed } = paths.length
    ? await supabase.storage.from(CO_BUCKET).createSignedUrls(paths, 60 * 60)
    : { data: [] };
  const fileUrl = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl]] : [])));

  const isOverdue = (c: (typeof cos)[number]) =>
    (c.status === "draft" || c.status === "sent") && c.due_date !== null && c.due_date < today;

  return (
    <>
      {/* Change Orders */}
      <Card id="change-orders" className="scroll-mt-4">
        <CardHeader>
          <CardTitle>Change Orders ({cos.length})</CardTitle>
          <CardAction>
            <Link href={`/projects/${projectId}/change-orders/new`} className={buttonVariants({ size: "sm" })}>
              <Plus /> New change order
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Box label="Original contract" value={formatMoney(summary.originalContract)} />
            <Box label="Approved" value={formatMoney(summary.approved)} />
            <Box label="Pending" value={formatMoney(summary.pending)} />
            <Box label="Revised contract" value={formatMoney(summary.revisedContract)} />
            <Box label="Overdue" value={String(summary.overdueCount)} tone={summary.overdueCount > 0 ? "red" : undefined} />
          </div>
          <div className="flex flex-col divide-y">
            {cos.length === 0 && <p className="text-sm text-muted-foreground">No change orders yet.</p>}
            {cos.map((c) => {
              const url = c.file_path ? fileUrl.get(c.file_path) : undefined;
              return (
                <div key={c.id} className={cn("flex items-start gap-3 py-3 first:pt-0 last:pb-0", c.status === "rejected" && "opacity-60")}>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="flex flex-wrap items-center gap-2">
                      <Link href={`/change-orders/${c.id}`} className="font-medium text-blue-700 hover:underline">
                        {c.co_number}
                      </Link>
                      <StatusBadge status={CHANGE_ORDER_STATUS[c.status]} />
                      {c.gc_co_number && <span className="text-muted-foreground">GC #{c.gc_co_number}</span>}
                    </p>
                    <p className="whitespace-pre-line">{c.description}</p>
                    <p className="text-muted-foreground">
                      {c.due_date && (
                        <span className={isOverdue(c) ? "font-medium text-red-600" : undefined}>
                          Due {formatDate(c.due_date)}
                          {isOverdue(c) && " · Overdue"}
                        </span>
                      )}
                      {c.cost_cents !== null && `${c.due_date ? " · " : ""}Cost ${formatMoney(c.cost_cents)}`}
                    </p>
                    {url && (
                      <a href={url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-blue-700 hover:underline">
                        <FileText className="size-3.5" /> {c.file_name ?? "File"}
                      </a>
                    )}
                  </div>
                  <span className="shrink-0 text-sm font-medium tabular-nums">{formatMoney(c.amount_cents)}</span>
                  <Link href={`/change-orders/${c.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                    Open
                  </Link>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Finance */}
      <Card id="finance" className="scroll-mt-4">
        <CardHeader>
          <CardTitle>Finance</CardTitle>
          <CardAction>
            <SheetForm
              title="Contract and billing"
              trigger={
                <Button variant="outline" size="sm">
                  <Pencil /> Edit
                </Button>
              }
            >
              <FinancialsForm projectId={projectId} values={financials} />
            </SheetForm>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Box label="Revised contract" value={formatMoney(summary.revisedContract)} />
            <Box label="Billed to date" value={formatMoney(financials.billed_to_date_cents)} />
            <Box label="Open AR" value={formatMoney(financials.open_ar_cents)} />
            <Box label="% complete" value={pct(percent)} />
            <Box
              label={overUnder > 0 ? "Over billed" : overUnder < 0 ? "Under billed" : "Over/under billed"}
              value={formatMoney(Math.abs(overUnder))}
              tone={overUnder < 0 ? "red" : overUnder > 0 ? "green" : undefined}
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium">Costs</p>
              <div className="flex items-center">
                <SheetForm
                  title="Add stage"
                  description="It goes after the last stage. Set its budget in Edit costs."
                  trigger={
                    <Button variant="ghost" size="sm">
                      <Plus /> Add stage
                    </Button>
                  }
                >
                  <AddStageForm projectId={projectId} />
                </SheetForm>
                <SheetForm title="Stages, budgets and actual costs" trigger={<Button variant="ghost" size="sm">Edit costs</Button>}>
                  <CostsForm projectId={projectId} stages={stageCosts} coActualCents={coActual} />
                </SheetForm>
              </div>
            </div>
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b text-left">
                  <th className="py-1.5 font-medium"></th>
                  <th className="py-1.5 text-right font-medium">Starting budget</th>
                  <th className="py-1.5 text-right font-medium">Actual</th>
                  <th className="py-1.5 text-right font-medium">% used</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {[...costs.rows, costs.total].map((row, i, all) => {
                  const over = row.percentUsed !== null && row.percentUsed > 1;
                  return (
                    <tr key={row.label} className={cn("border-b last:border-0", i === all.length - 1 && "font-semibold")}>
                      <td className="py-1.5">{row.label}</td>
                      <td className="py-1.5 text-right">{formatMoney(row.budget)}</td>
                      <td className="py-1.5 text-right">{formatMoney(row.actual)}</td>
                      <td className={cn("py-1.5 text-right", over && "font-medium text-red-600")}>{pct(row.percentUsed)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
