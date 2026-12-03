import { describe, expect, it } from "vitest";
import { formatMoney, lineAmount, sumCents, toCents } from "./money";

describe("toCents", () => {
  it.each([
    ["1,234.50", 123450],
    ["$1234.5", 123450],
    [" 75 ", 7500],
    [".99", 99],
    ["-20.10", -2010],
    [0.1 + 0.2, 30],
    [19.999, 2000],
  ])("parses %j", (input, expected) => {
    expect(toCents(input)).toBe(expected);
  });

  it.each(["", "abc", "1.2.3", ".", "-", null, undefined])("rejects %j", (input) => {
    expect(toCents(input)).toBeNull();
  });
});

describe("formatMoney", () => {
  it("formats dollars", () => {
    expect(formatMoney(123450)).toBe("$1,234.50");
    expect(formatMoney(0)).toBe("$0.00");
    expect(formatMoney(-50)).toBe("-$0.50");
  });
});

describe("lineAmount", () => {
  it("multiplies quantity by rate", () => {
    expect(lineAmount(3, 12500)).toBe(37500);
  });

  it("rounds fractional quantities to the cent", () => {
    expect(lineAmount(1.5, 3333)).toBe(5000); // 4999.5 -> 5000
    expect(lineAmount(0.25, 9500)).toBe(2375);
    expect(lineAmount(2.333, 100)).toBe(233);
  });
});

describe("sumCents", () => {
  it("adds, and is 0 for an empty list", () => {
    expect(sumCents([100, 250, -50])).toBe(300);
    expect(sumCents([])).toBe(0);
  });
});
