import type { Metadata } from "next";
import Link from "next/link";
import { Plus, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/page/page-header";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { formatDate, ohiToday } from "@/lib/format";
import { PROJECT_STATUS, type ProjectStatus } from "@/lib/labels";
import { getProjectPercents } from "@/lib/project-percent";
import { isStageLate } from "@/lib/rules/project-progress";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Projects" };

const FILTERS = {
  open: { label: "Open", statuses: ["upcoming", "active", "on_hold"] },
  complete: { label: "Complete", statuses: ["complete"] },
  all: { label: "All", statuses: ["upcoming", "active", "on_hold", "complete"] },
} satisfies Record<string, { label: string; statuses: ProjectStatus[] }>;

type Filter = keyof typeof FILTERS;

/** Commercial projects. Office sees all of them; field users see the ones they're on. */
export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const user = await getCurrentUser();
  const staff = isStaff(user.role);
  const { show } = await searchParams;
  const filter: Filter = show === "complete" || show === "all" ? show : "open";

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select(
      `id, project_number, name, status, start_date, end_date,
       customer:customers(name),
       site:sites(name, address_line1, city),
       foreman:profiles!projects_foreman_id_fkey(full_name),
       stages(status, percent_complete, finish_date)`,
    )
    .in("status", FILTERS[filter].statuses)
    .order("project_year", { ascending: false })
    .order("project_seq", { ascending: false });
  if (error) throw new Error("Couldn't load projects.");

  const today = ohiToday();
  const percents = await getProjectPercents(data.map((p) => p.id));
  const projects = data.map((p) => ({
    ...p,
    progress: {
      // Budget-weighted, from the database.
      percent: percents.get(p.id) ?? 0,
      lateStages: p.stages.filter((s) => isStageLate({ status: s.status, finishDate: s.finish_date }, today)).length,
    },
  }));

  return (
    <>
      <PageHeader
        title="Projects"
        description={staff ? "Commercial GC work: stages, inspections, logs and files." : "Projects you're on."}
        actions={
          staff && (
            <Link href="/projects/new" className={buttonVariants()}>
              <Plus /> New project
            </Link>
          )
        }
      />

      <div className="mb-3 flex gap-1 text-sm">
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <Link
            key={f}
            href={f === "open" ? "/projects" : `/projects?show=${f}`}
            className={cn("rounded-md px-3 py-1", f === filter ? "bg-primary text-primary-foreground" : "hover:bg-accent")}
          >
            {FILTERS[f].label}
          </Link>
        ))}
      </div>

      <Card>
        <CardContent className="flex flex-col divide-y">
          {projects.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {filter === "open" ? "No open projects." : "Nothing here."}
            </p>
          )}
          {projects.map((p) => (
            <Link
              key={p.id}
              href={`/projects/${p.id}`}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0 hover:bg-accent/50"
            >
              <div className="min-w-0 flex-1 basis-64">
                <p className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">{p.project_number}</span>
                  <span className="font-medium">{p.name}</span>
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {p.customer?.name}
                  {p.site && ` · ${p.site.name?.trim() || p.site.address_line1}, ${p.site.city}`}
                </p>
              </div>
              <div className="w-32 text-sm text-muted-foreground">{p.foreman?.full_name ?? "No foreman"}</div>
              <div className="w-40 text-sm text-muted-foreground">
                {p.start_date ? `${formatDate(p.start_date)} – ${p.end_date ? formatDate(p.end_date) : "?"}` : "No dates"}
              </div>
              <div className="flex w-36 items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-blue-700" style={{ width: `${p.progress.percent}%` }} />
                </div>
                <span className="w-9 text-right text-sm tabular-nums">{p.progress.percent}%</span>
              </div>
              <div className="flex w-36 items-center justify-end gap-2">
                {p.progress.lateStages > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600">
                    <TriangleAlert className="size-3.5" /> {p.progress.lateStages} late
                  </span>
                )}
                <StatusBadge status={PROJECT_STATUS[p.status]} />
              </div>
            </Link>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
