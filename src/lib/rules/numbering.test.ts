import { describe, expect, it } from "vitest";
import {
  formatChangeOrderNumber,
  formatProjectNumber,
  formatServiceCallNumber,
} from "./numbering";

describe("numbering", () => {
  it("formats service call numbers by year, like the doc's 26-0001", () => {
    expect(formatServiceCallNumber(2026, 1)).toBe("26-0001");
    expect(formatServiceCallNumber(2027, 1636)).toBe("27-1636");
    expect(formatServiceCallNumber(2100, 5)).toBe("00-0005");
  });

  it("doesn't truncate past 9999 in a year", () => {
    expect(formatServiceCallNumber(2026, 12345)).toBe("26-12345");
  });

  it("formats project numbers", () => {
    expect(formatProjectNumber(2026, 7)).toBe("26-P-007");
  });

  it("formats change order numbers", () => {
    expect(formatChangeOrderNumber(1)).toBe("CO-001");
    expect(formatChangeOrderNumber(42)).toBe("CO-042");
  });
});
