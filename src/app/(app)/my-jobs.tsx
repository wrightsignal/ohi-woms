import Link from "next/link";
import { HardHat, MapPin, Phone, TriangleAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import type { CurrentUser } from "@/lib/auth";
import { formatAddress, formatDayLong, formatTime, ohiLocalToIso, ohiToday, telHref, toOhiDateString } from "@/lib/format";
import { COMPLETION_STATUS, PROJECT_STATUS, type CompletionStatus } from "@/lib/labels";
import { getProjectPercents } from "@/lib/project-percent";
import { isStageLate } from "@/lib/rules/project-progress";
import { createClient } from "@/lib/supabase/server";

const UPCOMING_DAYS = 14;

type JobSummary = {
  id: string;
  job_number: string;
  issue_description: string;
  completion_status: CompletionStatus;
  onsite_contact_name: string | null;
  onsite_contact_phone: string | null;
  address: string;
  siteName: string | null;
};

function JobCard({ job, when }: { job: JobSummary; when?: string }) {
  return (
    <div className="flex items-stretch gap-2 rounded-lg border">
      <Link href={`/jobs/${job.id}`} className="flex min-w-0 flex-1 flex-col gap-1 p-3 active:bg-accent">
        <div className="flex items-center gap-2 text-sm">
          {when && <span className="font-semibold whitespace-nowrap">{when}</span>}
          <span className="whitespace-nowrap text-muted-foreground">{job.job_number}</span>
          <StatusBadge status={COMPLETION_STATUS[job.completion_status]} className="ml-auto" />
        </div>
        <p className="font-medium">{job.issue_description}</p>
        <p className="flex items-start gap-1 text-sm text-muted-foreground">
          <MapPin className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {job.siteName && `${job.siteName} · `}
            {job.address}
          </span>
        </p>
      </Link>
      {job.onsite_contact_phone && (
        <a
          href={telHref(job.onsite_contact_phone)}
          className="flex w-16 shrink-0 flex-col items-center justify-center gap-1 border-l text-xs text-blue-700 active:bg-accent"
          aria-label={`Call ${job.onsite_contact_name ?? "on-site contact"}`}
        >
          <Phone className="size-5" />
          Call
        </a>
      )}
    </div>
  );
}

/** Field home: today's visits, what's coming up, their projects, and other open jobs. */
export async function MyJobs({ user }: { user: CurrentUser }) {
  const supabase = await createClient();
  const today = ohiToday();
  const startOfToday = ohiLocalToIso(today, "00:00");
  const horizon = new Date(new Date(startOfToday).getTime() + UPCOMING_DAYS * 86_400_000).toISOString();

  const jobSelect =
    "id, job_number, issue_description, completion_status, onsite_contact_name, onsite_contact_phone, site:sites(name, address_line1, address_line2, city, state, zip)";

  const [{ data: visits }, { data: openJobs }, { data: projects }] = await Promise.all([
    supabase
      .from("visits")
      .select(`id, starts_at, ends_at, lead_tech_id, visit_helpers(user_id), service_call:service_calls(${jobSelect})`)
      .gte("ends_at", startOfToday)
      .lt("starts_at", horizon)
      .order("starts_at"),
    supabase
      .from("service_calls")
      .select(jobSelect)
      .neq("completion_status", "complete")
      .order("job_year", { ascending: false })
      .order("job_seq", { ascending: false }),
    // RLS limits field users to projects they're foreman or crew on.
    supabase
      .from("projects")
      .select(
        "id, project_number, name, status, site:sites(name, address_line1, address_line2, city, state, zip), stages(status, percent_complete, finish_date)",
      )
      .neq("status", "complete")
      .order("project_year", { ascending: false })
      .order("project_seq", { ascending: false }),
  ]);

  const toSummary = (j: NonNullable<typeof openJobs>[number]): JobSummary | null =>
    j.site
      ? {
          id: j.id,
          job_number: j.job_number,
          issue_description: j.issue_description,
          completion_status: j.completion_status,
          onsite_contact_name: j.onsite_contact_name,
          onsite_contact_phone: j.onsite_contact_phone,
          address: formatAddress(j.site),
          siteName: j.site.name,
        }
      : null;

  // Only visits this person is actually going on (a helper can see the job's other visits too).
  const mine = (visits ?? []).filter(
    (v) => v.lead_tech_id === user.id || v.visit_helpers.some((h) => h.user_id === user.id),
  );
  const todays = mine.filter((v) => toOhiDateString(v.starts_at) <= today);
  const upcoming = mine.filter((v) => toOhiDateString(v.starts_at) > today);
  const scheduledJobIds = new Set(mine.map((v) => v.service_call?.id));
  const unscheduled = (openJobs ?? []).filter((j) => !scheduledJobIds.has(j.id)).map(toSummary).filter((j) => j !== null);

  const percents = await getProjectPercents((projects ?? []).map((p) => p.id));

  const visitCard = (v: (typeof mine)[number], when: string) => {
    const job = v.service_call ? toSummary(v.service_call) : null;
    return job ? <JobCard key={v.id} job={job} when={when} /> : null;
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Today · {formatDayLong(startOfToday)}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {todays.length === 0 && <p className="text-sm text-muted-foreground">Nothing scheduled today.</p>}
          {todays.map((v) => visitCard(v, `${formatTime(v.starts_at)}–${formatTime(v.ends_at)}`))}
        </CardContent>
      </Card>

      {upcoming.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Coming up</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {upcoming.map((v) => visitCard(v, `${formatDayLong(v.starts_at)} ${formatTime(v.starts_at)}`))}
          </CardContent>
        </Card>
      )}

      {(projects ?? []).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>My projects</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {(projects ?? []).map((p) => {
              const progress = {
                percent: percents.get(p.id) ?? 0,
                lateStages: p.stages.filter((s) => isStageLate({ status: s.status, finishDate: s.finish_date }, today))
                  .length,
              };
              return (
                <Link key={p.id} href={`/projects/${p.id}`} className="flex flex-col gap-1 rounded-lg border p-3 active:bg-accent">
                  <div className="flex items-center gap-2 text-sm">
                    <HardHat className="size-4" />
                    <span className="whitespace-nowrap text-muted-foreground">{p.project_number}</span>
                    {progress.lateStages > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600">
                        <TriangleAlert className="size-3.5" /> {progress.lateStages} late
                      </span>
                    )}
                    <StatusBadge status={PROJECT_STATUS[p.status]} className="ml-auto" />
                  </div>
                  <p className="font-medium">{p.name}</p>
                  {p.site && (
                    <p className="flex items-start gap-1 text-sm text-muted-foreground">
                      <MapPin className="mt-0.5 size-3.5 shrink-0" />
                      <span>{formatAddress(p.site)}</span>
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className="h-full bg-blue-700" style={{ width: `${progress.percent}%` }} />
                    </div>
                    <span className="text-xs tabular-nums">{progress.percent}%</span>
                  </div>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      )}

      {unscheduled.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Other open jobs</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {unscheduled.map((j) => (
              <JobCard key={j.id} job={j} />
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
