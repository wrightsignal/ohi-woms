import { sumCents, type Cents } from "./money";

export const STAGE_NAMES = [
  "Temp Power and Lighting",
  "Rough In",
  "Above Ceiling",
  "Finish",
  "Final Inspection",
  "Punch",
] as const;

export type StageStatus = "not_started" | "in_progress" | "complete" | "blocked";

export type StageForProgress = {
  status: StageStatus;
  /** 0-100, entered by the PM for stages that are under way */
  percentComplete: number | null;
  /** The stage's starting budget */
  budget: Cents;
};

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** How far along one stage is, 0 to 1. A blocked stage keeps whatever % was reached. */
export function stageFraction(stage: StageForProgress): number {
  switch (stage.status) {
    case "complete":
      return 1;
    case "not_started":
      return 0;
    case "in_progress":
    case "blocked":
      return clamp((stage.percentComplete ?? 0) / 100);
  }
}

/**
 * Project % complete (0 to 1), weighted by each stage's budget, so Rough In and
 * Above Ceiling count for more than Punch. If no budgets are entered yet, every
 * stage counts equally.
 */
export function projectPercentComplete(stages: StageForProgress[]): number {
  if (stages.length === 0) return 0;
  const totalBudget = sumCents(stages.map((s) => Math.max(0, s.budget)));

  if (totalBudget === 0) {
    return stages.reduce((sum, s) => sum + stageFraction(s), 0) / stages.length;
  }
  return stages.reduce((sum, s) => sum + stageFraction(s) * Math.max(0, s.budget), 0) / totalBudget;
}

/**
 * Over/Under Billed = Billed to Date - (% complete x Revised Contract).
 * Positive = over billed (billed ahead of the work). Negative = under billed.
 */
export function overUnderBilled(
  billedToDate: Cents,
  percentComplete: number,
  revisedContract: Cents,
): Cents {
  return billedToDate - Math.round(clamp(percentComplete) * revisedContract);
}

/** A stage turns red when its finish date has passed and it isn't complete. */
export function isStageLate(
  stage: { status: StageStatus; finishDate: string | null },
  today: string,
): boolean {
  return stage.status !== "complete" && stage.finishDate !== null && stage.finishDate < today;
}

/**
 * What the projects list and header show: % complete (0-100, rounded) and how many
 * stages are late. Budgets are optional: with none, every stage counts equally.
 */
export function projectProgress(
  stages: { status: StageStatus; percentComplete: number | null; finishDate: string | null; budget?: Cents }[],
  today: string,
): { percent: number; lateStages: number } {
  return {
    percent: Math.round(
      projectPercentComplete(stages.map((s) => ({ ...s, budget: s.budget ?? 0 }))) * 100,
    ),
    lateStages: stages.filter((s) => isStageLate(s, today)).length,
  };
}

export type CostRow = {
  label: string;
  budget: Cents;
  actual: Cents;
  /** actual / budget, or null when there's no budget to compare against */
  percentUsed: number | null;
};

const costRow = (label: string, budget: Cents, actual: Cents): CostRow => ({
  label,
  budget,
  actual,
  percentUsed: budget > 0 ? actual / budget : null,
});

/**
 * The Finance tab Costs table: one row per stage, one row for approved change
 * orders (they belong to the project, not a stage), and a total row.
 */
export function buildCostsTable(
  stages: { name: string; budget: Cents; actual: Cents }[],
  approvedChangeOrders: Cents,
  changeOrderActual: Cents,
): { rows: CostRow[]; total: CostRow } {
  const rows = [
    ...stages.map((s) => costRow(s.name, s.budget, s.actual)),
    costRow("Approved Change Orders", approvedChangeOrders, changeOrderActual),
  ];
  const total = costRow(
    "Total",
    sumCents(rows.map((r) => r.budget)),
    sumCents(rows.map((r) => r.actual)),
  );
  return { rows, total };
}
