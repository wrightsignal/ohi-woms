import { describe, expect, it } from "vitest";
import { canEditChangeOrder, summarizeChangeOrders, type ChangeOrderForSummary } from "./change-orders";

const today = "2026-12-02";

describe("summarizeChangeOrders", () => {
  const cos: ChangeOrderForSummary[] = [
    { status: "approved", amount: 1_200_000, dueDate: "2026-10-01" },
    { status: "approved", amount: 60_000, dueDate: null },
    { status: "sent", amount: 340_000, dueDate: "2026-11-30" }, // overdue
    { status: "draft", amount: 50_000, dueDate: "2026-12-02" }, // due today: not overdue
    { status: "draft", amount: 25_000, dueDate: null },
    { status: "rejected", amount: 999_999, dueDate: "2026-01-01" }, // counts for nothing
  ];

  it("totals approved and pending, ignoring rejected", () => {
    const s = summarizeChangeOrders(21_546_000, cos, today);
    expect(s.originalContract).toBe(21_546_000);
    expect(s.approved).toBe(1_260_000);
    expect(s.pending).toBe(415_000);
  });

  it("revised contract is original plus approved only", () => {
    expect(summarizeChangeOrders(21_546_000, cos, today).revisedContract).toBe(22_806_000);
  });

  it("counts open change orders past their due date as overdue", () => {
    expect(summarizeChangeOrders(0, cos, today).overdueCount).toBe(1);
  });

  it("approved change orders are never overdue", () => {
    const s = summarizeChangeOrders(0, [{ status: "approved", amount: 1, dueDate: "2020-01-01" }], today);
    expect(s.overdueCount).toBe(0);
  });

  it("handles a project with no change orders", () => {
    expect(summarizeChangeOrders(500_000, [], today)).toEqual({
      originalContract: 500_000,
      approved: 0,
      pending: 0,
      revisedContract: 500_000,
      overdueCount: 0,
    });
  });
});

describe("canEditChangeOrder", () => {
  it("allows edits until the GC answers", () => {
    expect(canEditChangeOrder("draft")).toBe(true);
    expect(canEditChangeOrder("sent")).toBe(true);
    expect(canEditChangeOrder("approved")).toBe(false);
    expect(canEditChangeOrder("rejected")).toBe(false);
  });
});
