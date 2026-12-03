import { describe, expect, it } from "vitest";
import { parseVisit, wantsVisit } from "./visit-schema";

const LEAD = "11111111-1111-4111-8111-111111111111";
const HELPER = "22222222-2222-4222-8222-222222222222";

function form(fields: Record<string, string | string[]>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    for (const value of Array.isArray(v) ? v : [v]) fd.append(k, value);
  }
  return fd;
}

describe("parseVisit", () => {
  it("turns Cincinnati times into UTC and collects helpers", () => {
    const result = parseVisit(
      form({
        visit_date: "2026-12-10",
        visit_start: "10:00",
        visit_end: "12:00",
        visit_lead_tech_id: LEAD,
        helper_ids: [HELPER, HELPER, LEAD],
      }),
    );
    expect(result).toEqual({
      visit: {
        starts_at: "2026-12-10T15:00:00.000Z",
        ends_at: "2026-12-10T17:00:00.000Z",
        lead_tech_id: LEAD,
        helper_ids: [HELPER], // duplicates and the lead removed
        notes: null,
      },
    });
  });

  it("rejects a visit that ends before it starts", () => {
    expect(
      parseVisit(form({ visit_date: "2026-12-10", visit_start: "12:00", visit_end: "10:00", visit_lead_tech_id: LEAD })),
    ).toEqual({ error: "The visit has to end after it starts." });
  });

  it("needs a lead tech", () => {
    expect(parseVisit(form({ visit_date: "2026-12-10", visit_start: "10:00", visit_end: "12:00" }))).toHaveProperty(
      "error",
    );
  });
});

describe("wantsVisit", () => {
  it("is true only when a visit field is filled", () => {
    expect(wantsVisit(form({ visit_date: "", visit_start: "" }))).toBe(false);
    expect(wantsVisit(form({ visit_date: "2026-12-10" }))).toBe(true);
  });
});
