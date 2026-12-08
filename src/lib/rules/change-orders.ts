import { sumCents, type Cents } from "./money";

export type ChangeOrderStatus = "draft" | "sent" | "approved" | "rejected";

export type ChangeOrderForSummary = {
  status: ChangeOrderStatus;
  amount: Cents;
  /** "YYYY-MM-DD", or null if no due date */
  dueDate: string | null;
};

export type ChangeOrderSummary = {
  originalContract: Cents;
  approved: Cents;
  /** Draft + Sent: not yet approved */
  pending: Cents;
  /** Original + approved only */
  revisedContract: Cents;
  /** Draft or Sent with a due date before today */
  overdueCount: number;
};

const isOpen = (status: ChangeOrderStatus) => status === "draft" || status === "sent";

/**
 * Lines and wording can change while the CO is a draft or sent (the GC hasn't answered).
 * Approved or rejected ones are locked; "Back to draft" reopens them.
 */
export function canEditChangeOrder(status: ChangeOrderStatus): boolean {
  return isOpen(status);
}

/**
 * The summary boxes on the Change Orders tab. Rejected change orders stay in
 * the list but count toward nothing.
 *
 * @param today "YYYY-MM-DD" in OHI's time zone (America/New_York)
 */
export function summarizeChangeOrders(
  originalContract: Cents,
  changeOrders: ChangeOrderForSummary[],
  today: string,
): ChangeOrderSummary {
  const approved = sumCents(
    changeOrders.filter((co) => co.status === "approved").map((co) => co.amount),
  );
  const pending = sumCents(
    changeOrders.filter((co) => isOpen(co.status)).map((co) => co.amount),
  );
  const overdueCount = changeOrders.filter(
    (co) => isOpen(co.status) && co.dueDate !== null && co.dueDate < today,
  ).length;

  return {
    originalContract,
    approved,
    pending,
    revisedContract: originalContract + approved,
    overdueCount,
  };
}
