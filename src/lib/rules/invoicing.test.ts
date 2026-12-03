import { describe, expect, it } from "vitest";
import {
  deriveInvoicingStatus,
  linesSubtotal,
  outstandingBalance,
  type InvoiceForStatus,
} from "./invoicing";

const inv = (total: number, balance: number, extra: Partial<InvoiceForStatus> = {}): InvoiceForStatus => ({
  total,
  balance,
  isFinal: false,
  voided: false,
  ...extra,
});

describe("linesSubtotal", () => {
  it("adds quantity x rate across lines", () => {
    expect(
      linesSubtotal([
        { quantity: 2, rate: 12_500 }, // 2 hrs labor at $125
        { quantity: 1, rate: 8_999 }, // breaker
        { quantity: 1.5, rate: 9_500 }, // 1.5 hrs at $95
      ]),
    ).toBe(25_000 + 8_999 + 14_250);
  });

  it("is 0 for no lines", () => {
    expect(linesSubtotal([])).toBe(0);
  });
});

describe("deriveInvoicingStatus", () => {
  it("is Not Invoiced, or Ready to Invoice once flagged, with no invoices", () => {
    expect(deriveInvoicingStatus({ readyToInvoice: false, approvedQuoteTotal: null, invoices: [] })).toBe("not_invoiced");
    expect(deriveInvoicingStatus({ readyToInvoice: true, approvedQuoteTotal: null, invoices: [] })).toBe("ready_to_invoice");
  });

  it("is Partially Invoiced while invoices are below the approved quote", () => {
    expect(
      deriveInvoicingStatus({ readyToInvoice: true, approvedQuoteTotal: 500_000, invoices: [inv(200_000, 200_000)] }),
    ).toBe("partially_invoiced");
  });

  it("is Fully Invoiced once invoices reach the approved quote", () => {
    expect(
      deriveInvoicingStatus({
        readyToInvoice: true,
        approvedQuoteTotal: 500_000,
        invoices: [inv(200_000, 0), inv(300_000, 300_000)],
      }),
    ).toBe("fully_invoiced");
  });

  it("is Fully Invoiced when an invoice is marked final, quote or not", () => {
    expect(
      deriveInvoicingStatus({ readyToInvoice: true, approvedQuoteTotal: null, invoices: [inv(80_000, 80_000, { isFinal: true })] }),
    ).toBe("fully_invoiced");
  });

  it("without a quote or a final invoice, stays Partially Invoiced", () => {
    expect(
      deriveInvoicingStatus({ readyToInvoice: false, approvedQuoteTotal: null, invoices: [inv(80_000, 0)] }),
    ).toBe("partially_invoiced");
  });

  it("ignores voided invoices", () => {
    expect(
      deriveInvoicingStatus({
        readyToInvoice: true,
        approvedQuoteTotal: 500_000,
        invoices: [inv(500_000, 500_000, { voided: true, isFinal: true })],
      }),
    ).toBe("ready_to_invoice");
  });
});

describe("outstandingBalance", () => {
  it("adds open balances, skipping voided invoices", () => {
    expect(outstandingBalance([inv(100, 40), inv(200, 200), inv(300, 300, { voided: true })])).toBe(240);
  });
});
