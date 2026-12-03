import { z } from "zod";
import { ohiLocalToIso } from "@/lib/format";

const time = z.string().regex(/^\d{2}:\d{2}$/, "Pick a time.");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");

export type VisitInput = {
  starts_at: string;
  ends_at: string;
  lead_tech_id: string;
  helper_ids: string[];
  notes: string | null;
};

/**
 * Reads a visit from a form: date, start/end time (Cincinnati time), lead tech,
 * helpers (repeated "helper_ids" fields) and notes.
 */
export function parseVisit(formData: FormData): { visit: VisitInput } | { error: string } {
  const parsed = z
    .object({
      visit_date: date,
      visit_start: time,
      visit_end: time,
      visit_lead_tech_id: z.uuid("Pick who's going."),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { visit_date, visit_start, visit_end, visit_lead_tech_id } = parsed.data;
  if (visit_end <= visit_start) return { error: "The visit has to end after it starts." };

  const helperIds = formData
    .getAll("helper_ids")
    .filter((v): v is string => typeof v === "string" && z.uuid().safeParse(v).success)
    .filter((id) => id !== visit_lead_tech_id);

  const notes = formData.get("visit_notes");
  return {
    visit: {
      starts_at: ohiLocalToIso(visit_date, visit_start),
      ends_at: ohiLocalToIso(visit_date, visit_end),
      lead_tech_id: visit_lead_tech_id,
      helper_ids: [...new Set(helperIds)],
      notes: typeof notes === "string" && notes.trim() ? notes.trim() : null,
    },
  };
}

/** True when the form has any visit fields filled in. */
export function wantsVisit(formData: FormData): boolean {
  return ["visit_date", "visit_start", "visit_end"].some((k) => {
    const v = formData.get(k);
    return typeof v === "string" && v !== "";
  });
}
