import { describe, expect, it } from "vitest";
import {
  activeFilterCount,
  BUILT_IN_VIEWS,
  DEFAULT_CONFIG,
  filterJobs,
  jobNumberSortKey,
  readConfig,
  UNASSIGNED,
  type JobRow,
} from "./jobs-view";

const row = (over: Partial<JobRow>): JobRow => ({
  id: "x",
  job_number: "26-0001",
  job_year: 2026,
  job_seq: 1,
  customer_name: "Tri-State Surgery",
  site_label: "Surgery Center",
  issue_description: "No AC on lower lobby",
  lead_tech_id: "bruce",
  lead_tech_name: "Bruce",
  completion_status: "open",
  quote_status: "no_quote",
  invoicing_status: "not_invoiced",
  flagged: false,
  flag_reason: null,
  visit_count: 0,
  scheduled_at: null,
  ...over,
});

const rows = [
  row({ id: "a" }),
  row({ id: "b", completion_status: "complete", invoicing_status: "ready_to_invoice" }),
  row({ id: "c", quote_status: "quote_needed", lead_tech_id: null, lead_tech_name: null }),
  row({ id: "d", flagged: true, flag_reason: "Panel blocked", customer_name: "Enterprise Holdings" }),
];
const ids = (list: JobRow[]) => list.map((r) => r.id);
const view = (id: string) => BUILT_IN_VIEWS.find((v) => v.id === id)!.config;

describe("built-in views", () => {
  it("Open jobs hides completed work", () => {
    expect(ids(filterJobs(rows, view("open")))).toEqual(["a", "c", "d"]);
  });
  it("Ready to Invoice", () => {
    expect(ids(filterJobs(rows, view("ready")))).toEqual(["b"]);
  });
  it("Needs a quote", () => {
    expect(ids(filterJobs(rows, view("quote")))).toEqual(["c"]);
  });
  it("Flagged", () => {
    expect(ids(filterJobs(rows, view("flagged")))).toEqual(["d"]);
  });
  it("All jobs", () => {
    expect(ids(filterJobs(rows, view("all")))).toEqual(["a", "b", "c", "d"]);
  });
});

describe("filterJobs", () => {
  it("filters by tech, including unassigned", () => {
    expect(ids(filterJobs(rows, { ...DEFAULT_CONFIG, techIds: [UNASSIGNED] }))).toEqual(["c"]);
  });
  it("searches customer, issue and flag reason", () => {
    expect(ids(filterJobs(rows, { ...DEFAULT_CONFIG, search: "enterprise" }))).toEqual(["d"]);
    expect(ids(filterJobs(rows, { ...DEFAULT_CONFIG, search: "PANEL" }))).toEqual(["d"]);
  });
  it("combines filters", () => {
    expect(
      ids(filterJobs(rows, { ...DEFAULT_CONFIG, completion: ["open"], techIds: ["bruce"], flaggedOnly: true })),
    ).toEqual(["d"]);
  });
});

describe("readConfig", () => {
  it("fills in missing settings", () => {
    expect(readConfig({ flaggedOnly: true })).toEqual({ ...DEFAULT_CONFIG, flaggedOnly: true });
  });
  it("falls back to defaults on garbage", () => {
    expect(readConfig({ completion: ["exploded"] })).toEqual(DEFAULT_CONFIG);
    expect(readConfig(null)).toEqual(DEFAULT_CONFIG);
  });
});

describe("jobNumberSortKey", () => {
  it("orders by year, then sequence", () => {
    const keys = [
      jobNumberSortKey({ job_year: 2027, job_seq: 1 }),
      jobNumberSortKey({ job_year: 2026, job_seq: 1636 }),
      jobNumberSortKey({ job_year: 2026, job_seq: 2 }),
    ];
    expect([...keys].sort((a, b) => a - b)).toEqual([keys[2], keys[1], keys[0]]);
  });
});

describe("activeFilterCount", () => {
  it("counts filter groups, not values", () => {
    expect(activeFilterCount(DEFAULT_CONFIG)).toBe(0);
    expect(activeFilterCount({ ...DEFAULT_CONFIG, completion: ["open", "on_hold"], flaggedOnly: true })).toBe(2);
  });
});
