import { describe, expect, it } from "vitest";
import {
  approvedQuoteTotal,
  canEditQuote,
  canMoveQuote,
  canReviseQuote,
  jobQuoteStatus,
  parseQuoteLines,
  quoteSubtotal,
} from "./quotes";

describe("quoteSubtotal", () => {
  it("adds quantity x rate, to the cent", () => {
    expect(
      quoteSubtotal([
        { quantity: 1.5, rate: 9_500 }, // 1.5 hrs at $95
        { quantity: 2, rate: 4_250 }, // two breakers
      ]),
    ).toBe(14_250 + 8_500);
  });

  it("subtracts discount lines", () => {
    expect(quoteSubtotal([{ quantity: 1, rate: 100_000 }, { quantity: 1, rate: -5_000 }])).toBe(95_000);
  });
});

describe("quote states", () => {
  it("only drafts are editable", () => {
    expect(canEditQuote("draft")).toBe(true);
    for (const s of ["sent", "approved", "rejected", "revised"] as const) expect(canEditQuote(s)).toBe(false);
  });

  it("drafts can be sent, approved or declined directly", () => {
    expect(canMoveQuote("draft", "sent")).toBe(true);
    expect(canMoveQuote("draft", "approved")).toBe(true);
    expect(canMoveQuote("draft", "rejected")).toBe(true);
    expect(canMoveQuote("draft", "revised")).toBe(false);
  });

  it("decided quotes only move by revising", () => {
    expect(canMoveQuote("approved", "draft")).toBe(false);
    expect(canMoveQuote("approved", "rejected")).toBe(false);
    expect(canReviseQuote("approved")).toBe(true);
    expect(canReviseQuote("rejected")).toBe(true);
    expect(canReviseQuote("sent")).toBe(true);
    expect(canReviseQuote("draft")).toBe(false);
    expect(canReviseQuote("revised")).toBe(false);
  });
});

describe("jobQuoteStatus", () => {
  it("approved wins", () => {
    expect(jobQuoteStatus(["revised", "draft", "approved"])).toBe("quote_approved");
  });
  it("any draft or sent quote is in progress", () => {
    expect(jobQuoteStatus(["sent"])).toBe("quote_in_draft");
    expect(jobQuoteStatus(["rejected", "draft"])).toBe("quote_in_draft");
  });
  it("only declined or revised quotes means No Quote", () => {
    expect(jobQuoteStatus(["rejected"])).toBe("no_quote");
    expect(jobQuoteStatus(["revised", "rejected"])).toBe("no_quote");
  });
  it("no quotes left means it still needs one", () => {
    expect(jobQuoteStatus([])).toBe("quote_needed");
  });
});

describe("approvedQuoteTotal", () => {
  it("is the approved quote's subtotal", () => {
    expect(
      approvedQuoteTotal([
        { status: "revised", subtotal: 90_000 },
        { status: "approved", subtotal: 100_000 },
      ]),
    ).toBe(100_000);
  });
  it("adds up every approved quote, skipping the rest", () => {
    expect(
      approvedQuoteTotal([
        { status: "approved", subtotal: 100_000 },
        { status: "approved", subtotal: 22_750 },
        { status: "rejected", subtotal: 50_000 },
        { status: "draft", subtotal: 10_000 },
      ]),
    ).toBe(122_750);
  });
  it("is null with nothing approved", () => {
    expect(approvedQuoteTotal([{ status: "sent", subtotal: 100_000 }])).toBeNull();
  });
});

describe("parseQuoteLines", () => {
  const row = (description: string, quantity: string, rate: string) => ({ description, quantity, rate });

  it("turns typed rows into lines in cents and skips blank rows", () => {
    expect(
      parseQuoteLines([row(" Labor ", "1.5", "$95.00"), row("", "", ""), row("Breaker", "2", "1,042.50")]),
    ).toEqual({
      lines: [
        { description: "Labor", quantity: 1.5, rate: 9_500 },
        { description: "Breaker", quantity: 2, rate: 104_250 },
      ],
    });
  });

  it("defaults a blank quantity to 1", () => {
    expect(parseQuoteLines([row("Trip charge", "", "75")])).toEqual({
      lines: [{ description: "Trip charge", quantity: 1, rate: 7_500 }],
    });
  });

  it("allows a negative rate for a discount", () => {
    expect(parseQuoteLines([row("Discount", "1", "-50")])).toEqual({
      lines: [{ description: "Discount", quantity: 1, rate: -5_000 }],
    });
  });

  it("needs at least one line", () => {
    expect(parseQuoteLines([row("", "", "")])).toEqual({ error: "Add at least one line." });
  });

  it("names the line that's wrong", () => {
    expect(parseQuoteLines([row("Labor", "1", "95"), row("", "2", "10")])).toEqual({
      error: "Line 2: describe the work or material.",
    });
    expect(parseQuoteLines([row("Labor", "0", "95")])).toEqual({ error: "Line 1: quantity must be more than 0." });
    expect(parseQuoteLines([row("Labor", "abc", "95")])).toEqual({ error: "Line 1: quantity must be more than 0." });
    expect(parseQuoteLines([row("Labor", "1.2345", "95")])).toEqual({
      error: "Line 1: use at most 3 decimal places for quantity.",
    });
    expect(parseQuoteLines([row("Labor", "1", "")])).toEqual({ error: "Line 1: enter a price." });
  });
});
