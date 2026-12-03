import { lineAmount, sumCents, type Cents } from "./money";

export type InvoicingStatus =
  | "not_invoiced"
  | "ready_to_invoice"
  | "partially_invoiced"
  | "fully_invoiced";

export type LineInput = { quantity: number; rate: Cents };

/** Subtotal of quote or invoice lines. Sales tax is added by QuickBooks on sync. */
export function linesSubtotal(lines: LineInput[]): Cents {
  return sumCents(lines.map((l) => lineAmount(l.quantity, l.rate)));
}

export type InvoiceForStatus = {
  total: Cents;
  /** Balance still owed, from QuickBooks */
  balance: Cents;
  /** Office ticked "final invoice" */
  isFinal: boolean;
  voided: boolean;
};

/**
 * A service call's Invoicing Status:
 * - no invoices: "Ready to Invoice" once the office (or a tech marking Complete) says so
 * - any final invoice, or invoices covering the approved quote: "Fully Invoiced"
 * - otherwise: "Partially Invoiced"
 */
export function deriveInvoicingStatus(input: {
  readyToInvoice: boolean;
  approvedQuoteTotal: Cents | null;
  invoices: InvoiceForStatus[];
}): InvoicingStatus {
  const invoices = input.invoices.filter((i) => !i.voided);

  if (invoices.length === 0) {
    return input.readyToInvoice ? "ready_to_invoice" : "not_invoiced";
  }
  if (invoices.some((i) => i.isFinal)) return "fully_invoiced";

  const invoiced = sumCents(invoices.map((i) => i.total));
  if (input.approvedQuoteTotal !== null && invoiced >= input.approvedQuoteTotal) {
    return "fully_invoiced";
  }
  return "partially_invoiced";
}

/** The dashboard's Outstanding column: what the customer still owes across all invoices. */
export function outstandingBalance(invoices: InvoiceForStatus[]): Cents {
  return sumCents(invoices.filter((i) => !i.voided).map((i) => i.balance));
}
