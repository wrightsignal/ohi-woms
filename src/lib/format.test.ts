import { describe, expect, it } from "vitest";
import { formatAddress, formatDate, isoToOhiLocal, ohiLocalToIso, ohiToday, telHref } from "./format";

describe("ohiLocalToIso", () => {
  it("converts Cincinnati winter time (UTC-5)", () => {
    expect(ohiLocalToIso("2026-12-03", "10:00")).toBe("2026-12-03T15:00:00.000Z");
  });

  it("converts Cincinnati summer time (UTC-4)", () => {
    expect(ohiLocalToIso("2026-07-09", "10:00")).toBe("2026-07-09T14:00:00.000Z");
  });

  it("round-trips with isoToOhiLocal", () => {
    for (const [date, time] of [
      ["2026-03-08", "13:30"], // DST starts that morning
      ["2026-11-01", "08:15"], // DST ends that morning
      ["2026-12-31", "23:45"],
    ]) {
      expect(isoToOhiLocal(ohiLocalToIso(date, time))).toEqual({ date, time });
    }
  });
});

describe("ohiToday", () => {
  it("uses Cincinnati's date, not UTC's", () => {
    // 11pm Dec 2 in Cincinnati is already Dec 3 in UTC.
    expect(ohiToday(new Date("2026-12-03T04:00:00Z"))).toBe("2026-12-02");
  });
});

describe("formatDate", () => {
  it("doesn't shift plain calendar dates", () => {
    expect(formatDate("2026-12-03")).toBe("12/3/26");
  });
  it("shows instants in Cincinnati time", () => {
    expect(formatDate("2026-12-03T03:00:00Z")).toBe("12/2/26");
  });
  it("is blank for nothing", () => {
    expect(formatDate(null)).toBe("");
  });
});

describe("formatAddress", () => {
  it("joins the parts", () => {
    expect(
      formatAddress({ address_line1: "1 Main St", address_line2: "Suite 2", city: "Cincinnati", state: "OH", zip: "45202" }),
    ).toBe("1 Main St, Suite 2, Cincinnati, OH 45202");
    expect(formatAddress({ address_line1: "9 Enterprise Dr", city: "Mason", state: "OH" })).toBe(
      "9 Enterprise Dr, Mason, OH",
    );
  });
});

describe("telHref", () => {
  it("strips formatting", () => {
    expect(telHref("(513) 555-0100")).toBe("tel:5135550100");
  });
});
