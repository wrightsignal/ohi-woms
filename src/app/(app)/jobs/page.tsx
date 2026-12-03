import type { Metadata } from "next";
import { PageHeader } from "@/components/page/page-header";
import { requireRole } from "@/lib/auth";
import type { JobRow } from "@/lib/jobs-view";
import { createClient } from "@/lib/supabase/server";
import { JobsDashboard } from "./jobs-dashboard";

export const metadata: Metadata = { title: "Service Calls" };

export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const me = await requireRole("admin", "office");
  const { view } = await searchParams;

  const supabase = await createClient();
  const [jobs, views, techs] = await Promise.all([
    supabase
      .from("service_call_list")
      .select(
        "id, job_number, job_year, job_seq, customer_name, site_label, issue_description, lead_tech_id, lead_tech_name, completion_status, quote_status, invoicing_status, flagged, flag_reason, visit_count, scheduled_at",
      )
      .order("job_year", { ascending: false })
      .order("job_seq", { ascending: false }),
    supabase.from("saved_views").select("id, name, shared, owner_id, config").eq("page", "jobs").order("name"),
    supabase.from("profiles").select("id, full_name").eq("active", true).eq("role", "field").order("full_name"),
  ]);
  if (jobs.error) throw new Error("Couldn't load service calls.");

  // The view's columns are nullable in generated types; every real row has them.
  const rows = jobs.data as JobRow[];

  return (
    <>
      <PageHeader title="Service Calls" />
      <JobsDashboard
        rows={rows}
        savedViews={(views.data ?? []).map((v) => ({
          id: v.id,
          name: v.name,
          shared: v.shared,
          mine: v.owner_id === me.id,
          config: v.config,
        }))}
        techs={(techs.data ?? []).map((t) => ({ id: t.id, name: t.full_name }))}
        initialViewId={typeof view === "string" ? view : undefined}
      />
    </>
  );
}
