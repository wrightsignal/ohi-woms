import { z } from "zod";
import type { CompletionStatus, InvoicingStatus, QuoteStatus } from "@/lib/labels";

/** One row on the Jobs dashboard (from the service_call_list view). */
export type JobRow = {
  id: string;
  job_number: string;
  job_year: number;
  job_seq: number;
  customer_name: string;
  site_label: string;
  issue_description: string;
  lead_tech_id: string | null;
  lead_tech_name: string | null;
  completion_status: CompletionStatus;
  quote_status: QuoteStatus;
  invoicing_status: InvoicingStatus;
  flagged: boolean;
  flag_reason: string | null;
  visit_count: number;
  scheduled_at: string | null;
};

export const UNASSIGNED = "unassigned";

/** Dashboard columns, in display order. `id` is what saved views remember. */
export const JOB_COLUMNS = [
  { id: "job_number", label: "Job #", hideable: false },
  { id: "flagged", label: "Flag", hideable: true },
  { id: "property", label: "Customer / Property", hideable: true },
  { id: "issue_description", label: "Issue Description", hideable: true },
  { id: "lead_tech_name", label: "Assigned Tech", hideable: true },
  { id: "scheduled_at", label: "Scheduled", hideable: true },
  { id: "completion_status", label: "Completion", hideable: true },
  { id: "quote_status", label: "Quote", hideable: true },
  { id: "invoicing_status", label: "Invoicing", hideable: true },
  { id: "visit_count", label: "Visits", hideable: true },
] as const;

export type JobColumnId = (typeof JOB_COLUMNS)[number]["id"];

/** Everything a saved view remembers. Empty status lists mean "any". */
export const jobsViewConfigSchema = z.object({
  completion: z.array(z.enum(["open", "in_progress", "on_hold", "complete"])).default([]),
  quote: z.array(z.enum(["no_quote", "quote_needed", "quote_in_draft", "quote_approved"])).default([]),
  invoicing: z
    .array(z.enum(["not_invoiced", "ready_to_invoice", "partially_invoiced", "fully_invoiced"]))
    .default([]),
  techIds: z.array(z.string()).default([]),
  flaggedOnly: z.boolean().default(false),
  search: z.string().default(""),
  hidden: z.array(z.string()).default([]),
  sort: z.array(z.object({ id: z.string(), desc: z.boolean() })).default([{ id: "job_number", desc: true }]),
});

export type JobsViewConfig = z.infer<typeof jobsViewConfigSchema>;

export const DEFAULT_CONFIG: JobsViewConfig = jobsViewConfigSchema.parse({});

/** Read a saved config defensively: old or hand-edited configs fall back to defaults. */
export function readConfig(raw: unknown): JobsViewConfig {
  const parsed = jobsViewConfigSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_CONFIG;
}

export const BUILT_IN_VIEWS: { id: string; name: string; config: JobsViewConfig }[] = [
  { id: "open", name: "Open jobs", config: { ...DEFAULT_CONFIG, completion: ["open", "in_progress", "on_hold"] } },
  { id: "ready", name: "Ready to Invoice", config: { ...DEFAULT_CONFIG, invoicing: ["ready_to_invoice"] } },
  { id: "quote", name: "Needs a quote", config: { ...DEFAULT_CONFIG, quote: ["quote_needed"] } },
  { id: "flagged", name: "Flagged", config: { ...DEFAULT_CONFIG, flaggedOnly: true } },
  { id: "all", name: "All jobs", config: DEFAULT_CONFIG },
];

/** Applies a view's filters (not sorting; the table sorts). */
export function filterJobs(rows: JobRow[], config: JobsViewConfig): JobRow[] {
  const q = config.search.trim().toLowerCase();
  return rows.filter((r) => {
    if (config.completion.length && !config.completion.includes(r.completion_status)) return false;
    if (config.quote.length && !config.quote.includes(r.quote_status)) return false;
    if (config.invoicing.length && !config.invoicing.includes(r.invoicing_status)) return false;
    if (config.flaggedOnly && !r.flagged) return false;
    if (config.techIds.length) {
      const key = r.lead_tech_id ?? UNASSIGNED;
      if (!config.techIds.includes(key)) return false;
    }
    if (q) {
      const haystack = [r.job_number, r.customer_name, r.site_label, r.issue_description, r.lead_tech_name, r.flag_reason]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

/** Job numbers sort by year then sequence, so 27-0001 comes after 26-1636. */
export function jobNumberSortKey(row: Pick<JobRow, "job_year" | "job_seq">): number {
  return row.job_year * 100_000 + row.job_seq;
}

/** How many filters are active (for the "Filters (2)" button). */
export function activeFilterCount(config: JobsViewConfig): number {
  return (
    Number(config.completion.length > 0) +
    Number(config.quote.length > 0) +
    Number(config.invoicing.length > 0) +
    Number(config.techIds.length > 0) +
    Number(config.flaggedOnly)
  );
}
