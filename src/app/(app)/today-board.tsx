import Link from "next/link";
import { Flag, TriangleAlert } from "lucide-react";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatTime, ohiLocalToIso, ohiToday } from "@/lib/format";
import { formatMoney } from "@/lib/rules/money";
import type { JobRow } from "@/lib/jobs-view";
import { createClient } from "@/lib/supabase/server";

type ListJob = Pick<JobRow, "id" | "job_number" | "site_label" | "issue_description" | "flag_reason" | "lead_tech_name">;

function JobLine({ job, detail }: { job: ListJob; detail?: React.ReactNode }) {
  return (
    <Link href={`/jobs/${job.id}`} className="flex items-baseline gap-2 py-1.5 text-sm hover:bg-accent/50">
      <span className="w-16 shrink-0 font-medium">{job.job_number}</span>
      <span className="min-w-0 flex-1 truncate">
        {job.issue_description} <span className="text-muted-foreground">· {job.site_label}</span>
      </span>
      {detail && <span className="shrink-0 text-xs text-muted-foreground">{detail}</span>}
    </Link>
  );
}

function BoardCard({
  title,
  count,
  href,
  empty,
  children,
}: {
  title: React.ReactNode;
  count: number;
  href?: string;
  empty: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {title} <span className="text-muted-foreground">({count})</span>
        </CardTitle>
        {href && count > 0 && (
          <CardAction>
            <Link href={href} className="text-sm text-blue-700 hover:underline">
              View all
            </Link>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex flex-col divide-y">
        {count === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : children}
      </CardContent>
    </Card>
  );
}

const LIMIT = 8;

/** Admin/Office home: what needs attention today. */
export async function TodayBoard() {
  const supabase = await createClient();
  const start = ohiLocalToIso(ohiToday(), "00:00");
  const end = new Date(new Date(start).getTime() + 86_400_000).toISOString();
  const cols = "id, job_number, site_label, issue_description, flag_reason, lead_tech_name";

  const [visits, flagged, ready, quote, unassigned, sentQuotes, lateStages] = await Promise.all([
    supabase
      .from("visits")
      .select("id, starts_at, ends_at, lead:profiles!visits_lead_tech_id_fkey(full_name), service_call_id")
      .gte("starts_at", start)
      .lt("starts_at", end)
      .order("starts_at"),
    supabase.from("service_call_list").select(cols, { count: "exact" }).eq("flagged", true).order("job_seq", { ascending: false }).limit(LIMIT),
    supabase.from("service_call_list").select(cols, { count: "exact" }).eq("invoicing_status", "ready_to_invoice").order("job_seq").limit(LIMIT),
    supabase.from("service_call_list").select(cols, { count: "exact" }).eq("quote_status", "quote_needed").order("job_seq").limit(LIMIT),
    supabase
      .from("service_call_list")
      .select(cols, { count: "exact" })
      .is("lead_tech_id", null)
      .neq("completion_status", "complete")
      .order("job_seq")
      .limit(LIMIT),
    supabase
      .from("quotes")
      .select("id, quote_number, subtotal_cents, sent_at, service_call:service_calls(issue_description)", { count: "exact" })
      .eq("status", "sent")
      .order("sent_at")
      .limit(LIMIT),
    // Past their finish date and not complete, on projects still open.
    supabase
      .from("stages")
      .select("id, name, finish_date, project:projects!inner(id, project_number, name, status)", { count: "exact" })
      .lt("finish_date", ohiToday())
      .neq("status", "complete")
      .neq("project.status", "complete")
      .order("finish_date")
      .limit(LIMIT),
  ]);

  // Job details for today's visits.
  const visitJobIds = [...new Set((visits.data ?? []).map((v) => v.service_call_id))];
  const { data: visitJobs } = visitJobIds.length
    ? await supabase.from("service_call_list").select(cols).in("id", visitJobIds)
    : { data: [] };
  const jobById = new Map((visitJobs ?? []).map((j) => [j.id, j as ListJob]));

  const rows = (r: { data: unknown[] | null }) => (r.data ?? []) as ListJob[];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="lg:col-span-2">
        <BoardCard title="Today's visits" count={visits.data?.length ?? 0} empty="No visits scheduled today.">
          {(visits.data ?? []).map((v) => {
            const job = jobById.get(v.service_call_id);
            return job ? (
              <JobLine
                key={v.id}
                job={job}
                detail={`${formatTime(v.starts_at)}–${formatTime(v.ends_at)} · ${v.lead?.full_name ?? ""}`}
              />
            ) : null;
          })}
        </BoardCard>
      </div>

      <BoardCard
        title={
          <span className="inline-flex items-center gap-1.5">
            <Flag className="size-4 fill-red-600 text-red-600" /> Flagged
          </span>
        }
        count={flagged.count ?? 0}
        href="/jobs?view=flagged"
        empty="Nothing flagged."
      >
        {rows(flagged).map((j) => (
          <JobLine key={j.id} job={j} detail={j.flag_reason} />
        ))}
      </BoardCard>

      <BoardCard title="Not assigned" count={unassigned.count ?? 0} empty="Every open job has a tech.">
        {rows(unassigned).map((j) => (
          <JobLine key={j.id} job={j} />
        ))}
      </BoardCard>

      <BoardCard title="Needs a quote" count={quote.count ?? 0} href="/jobs?view=quote" empty="No quotes waiting.">
        {rows(quote).map((j) => (
          <JobLine key={j.id} job={j} detail={j.lead_tech_name} />
        ))}
      </BoardCard>

      <BoardCard title="Ready to invoice" count={ready.count ?? 0} href="/jobs?view=ready" empty="Nothing waiting to bill.">
        {rows(ready).map((j) => (
          <JobLine key={j.id} job={j} />
        ))}
      </BoardCard>

      <BoardCard title="Quotes awaiting an answer" count={sentQuotes.count ?? 0} empty="No quotes out with customers.">
        {(sentQuotes.data ?? []).map((q) => (
          <Link key={q.id} href={`/quotes/${q.id}`} className="flex items-baseline gap-2 py-1.5 text-sm hover:bg-accent/50">
            <span className="w-24 shrink-0 font-medium">{q.quote_number}</span>
            <span className="min-w-0 flex-1 truncate">{q.service_call?.issue_description}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatMoney(q.subtotal_cents)} · sent {formatDate(q.sent_at)}
            </span>
          </Link>
        ))}
      </BoardCard>

      <BoardCard
        title={
          <span className="inline-flex items-center gap-1.5">
            <TriangleAlert className="size-4 text-red-600" /> Late stages
          </span>
        }
        count={lateStages.count ?? 0}
        href="/projects"
        empty="Every project stage is on schedule."
      >
        {(lateStages.data ?? []).map((s) => (
          <Link
            key={s.id}
            href={`/projects/${s.project.id}#stages`}
            className="flex items-baseline gap-2 py-1.5 text-sm hover:bg-accent/50"
          >
            <span className="w-20 shrink-0 font-medium">{s.project.project_number}</span>
            <span className="min-w-0 flex-1 truncate">
              {s.name} <span className="text-muted-foreground">· {s.project.name}</span>
            </span>
            <span className="shrink-0 text-xs text-red-600">due {formatDate(s.finish_date)}</span>
          </Link>
        ))}
      </BoardCard>
    </div>
  );
}
