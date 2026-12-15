"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { firstError, formObject, optionalMoney, type ActionState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

// Project finance is office-only. Every action re-checks the role; the tables also have
// no field policies at all. (Change orders live in ../change-orders/actions.ts.)

const STAFF = ["admin", "office"] as const;
const RELOAD = "Something went wrong. Reload and try again.";

/** Blank counts as $0 for the finance numbers. */
const moneyOrZero = optionalMoney.transform((v) => v ?? 0);

const financialsSchema = z.object({
  project_id: z.uuid(),
  original_contract: moneyOrZero,
  billed_to_date: moneyOrZero,
  open_ar: moneyOrZero,
});

export async function saveFinancials(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const parsed = financialsSchema.safeParse(formObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("project_financials").upsert({
    project_id: d.project_id,
    original_contract_cents: d.original_contract,
    billed_to_date_cents: d.billed_to_date,
    open_ar_cents: d.open_ar,
  });
  if (error) return { error: "Couldn't save the numbers." };
  refresh();
  return { ok: true, message: "Saved." };
}

/** The Costs table: each stage's name, budget and actual, plus actual cost on approved COs. */
export async function saveCosts(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(...STAFF);
  const projectId = z.uuid().safeParse(formData.get("project_id"));
  if (!projectId.success) return { error: RELOAD };

  const supabase = await createClient();
  const { data: stages } = await supabase.from("stages").select("id, name").eq("project_id", projectId.data);
  if (!stages) return { error: RELOAD };

  const rows = [];
  const renames: { id: string; name: string }[] = [];
  for (const stage of stages) {
    const rawName = formData.get(`name_${stage.id}`);
    if (typeof rawName === "string") {
      const name = rawName.trim();
      if (!name) return { error: "Every stage needs a name." };
      if (name.length > 100) return { error: "Keep stage names under 100 characters." };
      if (name !== stage.name) renames.push({ id: stage.id, name });
    }
    const budget = moneyOrZero.safeParse(formData.get(`budget_${stage.id}`) ?? "");
    const actual = moneyOrZero.safeParse(formData.get(`actual_${stage.id}`) ?? "");
    if (!budget.success || !actual.success) {
      return { error: `${stage.name}: ${firstError((budget.error ?? actual.error)!)}` };
    }
    rows.push({ stage_id: stage.id, budget_cents: budget.data, actual_cents: actual.data });
  }
  const coActual = moneyOrZero.safeParse(formData.get("co_actual") ?? "");
  if (!coActual.success) return { error: `Change orders: ${firstError(coActual.error)}` };

  const [budgets, financials] = await Promise.all([
    supabase.from("stage_budgets").upsert(rows),
    supabase
      .from("project_financials")
      .upsert({ project_id: projectId.data, co_actual_cost_cents: coActual.data }),
  ]);
  if (budgets.error || financials.error) return { error: "Couldn't save the costs." };
  for (const r of renames) {
    const { error } = await supabase.from("stages").update({ name: r.name }).eq("id", r.id);
    if (error) return { error: "Couldn't rename the stages." };
  }
  refresh();
  return { ok: true, message: "Costs saved." };
}
