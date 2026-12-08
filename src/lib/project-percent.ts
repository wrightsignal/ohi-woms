import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * Budget-weighted % complete (0-100) for each project, keyed by id. Comes from the
 * database so field users get the same number as the office without seeing budgets.
 * Same formula as projectPercentComplete() in src/lib/rules/project-progress.ts.
 */
export async function getProjectPercents(projectIds: string[]): Promise<Map<string, number>> {
  if (projectIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("project_percent_complete", { p_project_ids: projectIds });
  if (error) throw new Error("Couldn't load % complete.");
  return new Map(data.map((r) => [r.project_id, r.percent]));
}
