"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Field, FormError, SubmitButton, useActionResult, useCloseSheet } from "@/components/forms/form-kit";
import type { ActionState } from "@/lib/forms";
import { saveCosts, saveFinancials } from "./finance-actions";

const empty: ActionState = {};

/** Cents as a plain number for an input: 123450 -> "1234.50". */
const dollars = (cents: number | null | undefined) => (cents === null || cents === undefined ? "" : (cents / 100).toFixed(2));

export function FinancialsForm({
  projectId,
  values,
}: {
  projectId: string;
  values: { original_contract_cents: number; billed_to_date_cents: number; open_ar_cents: number };
}) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(saveFinancials, empty);
  useActionResult(state, close);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="project_id" value={projectId} />
      <Field label="Original contract" htmlFor="original_contract">
        <Input id="original_contract" name="original_contract" inputMode="decimal" defaultValue={dollars(values.original_contract_cents)} />
      </Field>
      <Field label="Billed to date" htmlFor="billed_to_date">
        <Input id="billed_to_date" name="billed_to_date" inputMode="decimal" defaultValue={dollars(values.billed_to_date_cents)} />
      </Field>
      <Field label="Open AR" htmlFor="open_ar" hint="What the GC still owes on what's been billed.">
        <Input id="open_ar" name="open_ar" inputMode="decimal" defaultValue={dollars(values.open_ar_cents)} />
      </Field>
      <FormError state={state} />
      <SubmitButton pending={pending}>Save</SubmitButton>
    </form>
  );
}

export function CostsForm({
  projectId,
  stages,
  coActualCents,
}: {
  projectId: string;
  stages: { id: string; name: string; budget_cents: number; actual_cents: number }[];
  coActualCents: number;
}) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(saveCosts, empty);
  useActionResult(state, close);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="project_id" value={projectId} />
      <div className="grid grid-cols-[1fr_7rem_7rem] items-center gap-x-3 gap-y-2 text-sm">
        <span className="text-xs font-medium text-muted-foreground">Stage</span>
        <span className="text-xs font-medium text-muted-foreground">Starting budget</span>
        <span className="text-xs font-medium text-muted-foreground">Actual</span>
        {stages.map((s) => (
          <StageCostRow key={s.id} id={s.id} name={s.name} budget={s.budget_cents} actual={s.actual_cents} />
        ))}
        <span>Approved Change Orders</span>
        <span className="text-xs text-muted-foreground">From approved COs</span>
        <Input name="co_actual" inputMode="decimal" aria-label="Change orders actual" defaultValue={dollars(coActualCents)} />
      </div>
      <p className="text-xs text-muted-foreground">Budgets also weight each stage in % complete.</p>
      <FormError state={state} />
      <SubmitButton pending={pending}>Save costs</SubmitButton>
    </form>
  );
}

/** One stage: its name (renamable here too), budget and actual. */
function StageCostRow({ id, name, budget, actual }: { id: string; name: string; budget: number; actual: number }) {
  return (
    <>
      <Input name={`name_${id}`} aria-label="Stage name" defaultValue={name} required maxLength={100} />
      <Input name={`budget_${id}`} inputMode="decimal" aria-label={`${name} budget`} defaultValue={dollars(budget)} />
      <Input name={`actual_${id}`} inputMode="decimal" aria-label={`${name} actual`} defaultValue={dollars(actual)} />
    </>
  );
}
