import { describe, expect, it } from "vitest";
import {
  buildCostsTable,
  isStageLate,
  overUnderBilled,
  projectPercentComplete,
  projectProgress,
  stageFraction,
  type StageForProgress,
} from "./project-progress";

describe("projectProgress", () => {
  const stage = (status: StageForProgress["status"], percentComplete: number | null, finishDate: string | null) => ({
    status,
    percentComplete,
    finishDate,
  });

  it("weights stages equally without budgets and counts late ones", () => {
    const result = projectProgress(
      [
        stage("complete", null, "2026-01-01"), // done, so never late
        stage("in_progress", 50, "2026-01-10"), // late
        stage("not_started", null, "2026-03-01"),
        stage("not_started", null, null),
      ],
      "2026-02-01",
    );
    expect(result).toEqual({ percent: 38, lateStages: 1 }); // (1 + 0.5) / 4 = 37.5%
  });

  it("is 0% with nothing started", () => {
    expect(projectProgress([stage("not_started", null, null)], "2026-02-01")).toEqual({ percent: 0, lateStages: 0 });
  });
});

describe("stageFraction", () => {
  it("uses status, and the PM's % for stages under way", () => {
    expect(stageFraction({ status: "complete", percentComplete: 40, budget: 0 })).toBe(1);
    expect(stageFraction({ status: "not_started", percentComplete: 40, budget: 0 })).toBe(0);
    expect(stageFraction({ status: "in_progress", percentComplete: 40, budget: 0 })).toBe(0.4);
    expect(stageFraction({ status: "blocked", percentComplete: 70, budget: 0 })).toBe(0.7);
    expect(stageFraction({ status: "in_progress", percentComplete: null, budget: 0 })).toBe(0);
    expect(stageFraction({ status: "in_progress", percentComplete: 140, budget: 0 })).toBe(1);
  });
});

describe("projectPercentComplete", () => {
  it("weights stages by budget, so big stages count for more", () => {
    const stages: StageForProgress[] = [
      { status: "complete", percentComplete: null, budget: 1_000_000 }, // Temp Power
      { status: "in_progress", percentComplete: 50, budget: 6_000_000 }, // Rough In
      { status: "not_started", percentComplete: null, budget: 3_000_000 }, // Above Ceiling
    ];
    // (1.0 x 1M + 0.5 x 6M + 0) / 10M = 0.4
    expect(projectPercentComplete(stages)).toBeCloseTo(0.4);
  });

  it("falls back to equal weights before budgets are entered", () => {
    const stages: StageForProgress[] = [
      { status: "complete", percentComplete: null, budget: 0 },
      { status: "in_progress", percentComplete: 50, budget: 0 },
      { status: "not_started", percentComplete: null, budget: 0 },
      { status: "not_started", percentComplete: null, budget: 0 },
    ];
    expect(projectPercentComplete(stages)).toBeCloseTo(0.375);
  });

  it("is 0 with no stages and 1 when everything is complete", () => {
    expect(projectPercentComplete([])).toBe(0);
    expect(
      projectPercentComplete([
        { status: "complete", percentComplete: null, budget: 5 },
        { status: "complete", percentComplete: null, budget: 0 },
      ]),
    ).toBe(1);
  });
});

describe("overUnderBilled", () => {
  it("is positive when billing is ahead of the work", () => {
    // Billed $600k on a $1M contract that's 50% done -> $100k over billed
    expect(overUnderBilled(60_000_000, 0.5, 100_000_000)).toBe(10_000_000);
  });

  it("is negative when billing is behind", () => {
    expect(overUnderBilled(30_000_000, 0.5, 100_000_000)).toBe(-20_000_000);
  });

  it("rounds earned revenue to the cent", () => {
    expect(overUnderBilled(0, 1 / 3, 100)).toBe(-33);
  });
});

describe("isStageLate", () => {
  const today = "2026-12-02";
  it("is late when the finish date passed and it isn't complete", () => {
    expect(isStageLate({ status: "in_progress", finishDate: "2026-12-01" }, today)).toBe(true);
    expect(isStageLate({ status: "blocked", finishDate: "2026-11-01" }, today)).toBe(true);
  });
  it("is not late on its finish date, when complete, or with no date", () => {
    expect(isStageLate({ status: "in_progress", finishDate: "2026-12-02" }, today)).toBe(false);
    expect(isStageLate({ status: "complete", finishDate: "2026-11-01" }, today)).toBe(false);
    expect(isStageLate({ status: "not_started", finishDate: null }, today)).toBe(false);
  });
});

describe("buildCostsTable", () => {
  it("adds a change-order row and a total row", () => {
    const { rows, total } = buildCostsTable(
      [
        { name: "Rough In", budget: 100_000, actual: 50_000 },
        { name: "Punch", budget: 0, actual: 0 },
      ],
      20_000,
      5_000,
    );
    expect(rows.map((r) => r.label)).toEqual(["Rough In", "Punch", "Approved Change Orders"]);
    expect(rows[0].percentUsed).toBe(0.5);
    expect(rows[1].percentUsed).toBeNull();
    expect(rows[2].percentUsed).toBe(0.25);
    expect(total).toEqual({ label: "Total", budget: 120_000, actual: 55_000, percentUsed: 55_000 / 120_000 });
  });

  it("matches the totals in the Finance screenshot from the requirements doc", () => {
    // Updated budget $2,225,968.00, actual $1,372,408.36 -> 61.65% used
    const { total } = buildCostsTable(
      [{ name: "All stages", budget: 222_596_800, actual: 137_240_836 }],
      0,
      0,
    );
    expect(total.percentUsed! * 100).toBeCloseTo(61.65, 2);
  });
});
