import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarDays, FileCheck2, Mail, MapPin, Pencil, Phone, Plus, TriangleAlert, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SheetForm } from "@/components/forms/form-kit";
import { StatusBadge } from "@/components/status-badge";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { formatAddress, formatDate, formatDayLong, formatTime, isoToOhiLocal, ohiToday, telHref } from "@/lib/format";
import { INSPECTION_RESULT, PROJECT_STATUS, STAGE_STATUS } from "@/lib/labels";
import { getPeopleOptions } from "@/lib/lookups";
import { getProjectPercents } from "@/lib/project-percent";
import { formatMoney } from "@/lib/rules/money";
import { isStageLate } from "@/lib/rules/project-progress";
import { createClient } from "@/lib/supabase/server";
import { JobActivity } from "../../jobs/[id]/job-activity";
import { ProjectFinance } from "./project-finance";
import {
  AddStageForm,
  DeleteStageButton,
  DeleteInspectionButton,
  EditProjectForm,
  InspectionForm,
  ProjectContactsForm,
  StageForm,
} from "../project-forms";

export const metadata: Metadata = { title: "Project" };

const SECTIONS = [
  { id: "info", label: "Project Info" },
  { id: "stages", label: "Stages" },
  { id: "logs", label: "Daily Logs" },
  { id: "inspections", label: "Inspections" },
  { id: "files", label: "Files" },
];

function Label({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{children}</p>;
}

export default async function ProjectPage({ params, searchParams }: PageProps<"/projects/[id]">) {
  const user = await getCurrentUser();
  const staff = isStaff(user.role);
  const { id } = await params;
  const { created } = await searchParams;

  const supabase = await createClient();
  const { data: project } = await supabase
    .from("projects")
    .select(
      `id, project_number, name, status, job_type, square_feet, permit_obtained, start_date, end_date,
       foreman_id, pm_id, notes, site_id,
       customer:customers(id, name, phone),
       site:sites(name, address_line1, address_line2, city, state, zip, notes),
       foreman:profiles!projects_foreman_id_fkey(full_name, phone),
       pm:profiles!projects_pm_id_fkey(full_name, phone),
       project_crew(user_id, profiles(full_name)),
       project_contacts(contact_id, contacts(id, name, title, phone, email)),
       stages(id, position, name, status, percent_complete, start_date, finish_date, notes),
       inspections(id, name, stage_id, scheduled_at, result, notes)`,
    )
    .eq("id", id)
    .order("position", { referencedTable: "stages" })
    .order("scheduled_at", { referencedTable: "inspections", nullsFirst: false })
    .maybeSingle();
  // RLS hides projects a field user isn't on, so "not found" covers "not yours" too.
  if (!project || !project.customer || !project.site) notFound();

  const today = ohiToday();
  const [percents, openAr] = await Promise.all([
    getProjectPercents([project.id]),
    staff
      ? supabase
          .from("project_financials")
          .select("open_ar_cents")
          .eq("project_id", project.id)
          .maybeSingle()
          .then(({ data }) => data?.open_ar_cents ?? 0)
      : null,
  ]);
  const progress = {
    percent: percents.get(project.id) ?? 0,
    lateStages: project.stages.filter((s) => isStageLate({ status: s.status, finishDate: s.finish_date }, today)).length,
  };
  const sections = staff
    ? [...SECTIONS.slice(0, 4), { id: "change-orders", label: "Change Orders" }, { id: "finance", label: "Finance" }, SECTIONS[4]]
    : SECTIONS;
  const address = formatAddress(project.site);
  const crew = project.project_crew.map((c) => c.profiles?.full_name).filter(Boolean);
  const contacts = project.project_contacts.flatMap((c) => (c.contacts ? [c.contacts] : []));
  const stageName = new Map(project.stages.map((s) => [s.id, s.name]));

  // Office-only data for the edit sheets.
  const [people, gc] = staff
    ? await Promise.all([
        getPeopleOptions(),
        supabase
          .from("customers")
          .select("sites(id, name, address_line1), contacts(id, name, title)")
          .eq("id", project.customer.id)
          .order("name", { referencedTable: "contacts" })
          .single()
          .then(({ data }) => data),
      ])
    : [[], null];

  return (
    <div className="mx-auto flex max-w-5xl gap-6">
      {/* Left menu (desktop). On phones the sections just stack. */}
      <nav className="sticky top-4 hidden h-fit w-40 shrink-0 flex-col gap-1 text-sm lg:flex">
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="rounded-md px-3 py-1.5 text-muted-foreground hover:bg-accent hover:text-foreground">
            {s.label}
          </a>
        ))}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {created === "1" && (
          <p className="rounded-md border border-green-600/30 bg-green-50 p-3 text-sm text-green-800">
            Project created with its six stages. Set the stage dates below.
          </p>
        )}

        {/* Header */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{project.project_number}</span>
            <StatusBadge status={PROJECT_STATUS[project.status]} />
            {progress.lateStages > 0 && (
              <span className="inline-flex items-center gap-1 font-medium text-red-600">
                <TriangleAlert className="size-4" /> {progress.lateStages} late stage{progress.lateStages > 1 && "s"}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
          <p className="text-sm text-muted-foreground">
            GC:{" "}
            {staff ? (
              <Link href={`/customers/${project.customer.id}`} className="hover:underline">
                {project.customer.name}
              </Link>
            ) : (
              project.customer.name
            )}
          </p>
          <div className="flex items-center gap-3">
            <div className="h-2.5 max-w-md flex-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-blue-700" style={{ width: `${progress.percent}%` }} />
            </div>
            <span className="text-sm font-medium tabular-nums">{progress.percent}% complete</span>
            {openAr !== null && (
              <span className="ml-auto text-sm text-muted-foreground">
                Open AR <span className="font-medium text-foreground tabular-nums">{formatMoney(openAr)}</span>
              </span>
            )}
          </div>
        </div>

        {/* Project Info */}
        <Card id="info" className="scroll-mt-4">
          <CardHeader>
            <CardTitle>Project Info</CardTitle>
            {staff && gc && (
              <CardAction>
                <SheetForm
                  title="Edit project"
                  trigger={
                    <Button variant="outline" size="sm">
                      <Pencil /> Edit
                    </Button>
                  }
                >
                  <EditProjectForm
                    project={{ ...project, crew_ids: project.project_crew.map((c) => c.user_id) }}
                    people={people}
                    sites={gc.sites.map((s) => ({ id: s.id, label: s.name?.trim() || s.address_line1 }))}
                  />
                </SheetForm>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>Job address</Label>
              <a
                href={`https://maps.google.com/?q=${encodeURIComponent(address)}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-start gap-2 text-blue-700 hover:underline"
              >
                <MapPin className="mt-0.5 size-4 shrink-0" /> {address}
              </a>
              {project.site.notes && <p className="text-sm whitespace-pre-line text-muted-foreground">{project.site.notes}</p>}
            </div>
            <div className="flex flex-col gap-1.5 text-sm">
              <Label>Schedule</Label>
              <p className="flex items-center gap-2">
                <CalendarDays className="size-4" />
                {project.start_date
                  ? `${formatDate(project.start_date)} – ${project.end_date ? formatDate(project.end_date) : "?"}`
                  : "No dates yet"}
              </p>
              <p className="flex items-center gap-2">
                <FileCheck2 className="size-4" /> {project.permit_obtained ? "Permit obtained" : "No permit yet"}
              </p>
              {(project.job_type || project.square_feet) && (
                <p className="text-muted-foreground">
                  {[project.job_type, project.square_feet && `${project.square_feet.toLocaleString()} sq ft`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5 text-sm">
              <Label>OHI team</Label>
              <p>
                <span className="text-muted-foreground">Foreman: </span>
                {project.foreman?.full_name ?? "Not assigned"}
                {project.foreman?.phone && (
                  <a href={telHref(project.foreman.phone)} className="ml-2 text-blue-700 hover:underline">
                    {project.foreman.phone}
                  </a>
                )}
              </p>
              <p>
                <span className="text-muted-foreground">PM: </span>
                {project.pm?.full_name ?? "None"}
                {project.pm?.phone && (
                  <a href={telHref(project.pm.phone)} className="ml-2 text-blue-700 hover:underline">
                    {project.pm.phone}
                  </a>
                )}
              </p>
              <p className="flex items-start gap-2">
                <Users className="mt-0.5 size-4 shrink-0" /> {crew.length > 0 ? crew.join(", ") : "No crew listed"}
              </p>
            </div>
            <div className="flex flex-col gap-1.5 text-sm">
              <div className="flex items-center justify-between">
                <Label>GC contacts</Label>
                {staff && gc && (
                  <SheetForm title="GC contacts on this project" trigger={<Button variant="ghost" size="sm">Choose</Button>}>
                    <ProjectContactsForm
                      projectId={project.id}
                      contacts={gc.contacts}
                      selected={contacts.map((c) => c.id)}
                    />
                  </SheetForm>
                )}
              </div>
              {contacts.length === 0 && <p className="text-muted-foreground">None picked.</p>}
              {contacts.map((c) => (
                <div key={c.id}>
                  <p className="font-medium">
                    {c.name}
                    {c.title && <span className="font-normal text-muted-foreground"> · {c.title}</span>}
                  </p>
                  <div className="flex flex-wrap gap-x-3">
                    {c.phone && (
                      <a href={telHref(c.phone)} className="inline-flex items-center gap-1 text-blue-700 hover:underline">
                        <Phone className="size-3.5" /> {c.phone}
                      </a>
                    )}
                    {c.email && (
                      <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 break-all text-blue-700 hover:underline">
                        <Mail className="size-3.5" /> {c.email}
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {project.notes && (
              <div className="flex flex-col gap-1.5 text-sm sm:col-span-2">
                <Label>Notes</Label>
                <p className="whitespace-pre-line">{project.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Stages */}
        <Card id="stages" className="scroll-mt-4">
          <CardHeader>
            <CardTitle>Stages</CardTitle>
            {staff && (
              <CardAction>
                <SheetForm
                  title="Add stage"
                  description="It goes after the last stage."
                  trigger={
                    <Button size="sm" variant="outline">
                      <Plus /> Add stage
                    </Button>
                  }
                >
                  <AddStageForm projectId={project.id} />
                </SheetForm>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="flex flex-col divide-y">
            {project.stages.length === 0 && <p className="text-sm text-muted-foreground">No stages.</p>}
            {project.stages.map((stage, index) => {
              const late = isStageLate({ status: stage.status, finishDate: stage.finish_date }, today);
              return (
                <div key={stage.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="mt-0.5 w-5 text-sm text-muted-foreground tabular-nums">{index + 1}</span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{stage.name}</span>
                      <StatusBadge status={STAGE_STATUS[stage.status]} />
                      {(stage.status === "in_progress" || stage.status === "blocked") && stage.percent_complete !== null && (
                        <span className="text-muted-foreground tabular-nums">{stage.percent_complete}%</span>
                      )}
                    </p>
                    <p className={late ? "font-medium text-red-600" : "text-muted-foreground"}>
                      {stage.start_date || stage.finish_date
                        ? `${stage.start_date ? formatDate(stage.start_date) : "?"} – ${stage.finish_date ? formatDate(stage.finish_date) : "?"}`
                        : "No dates"}
                      {late && " · Late"}
                    </p>
                    {stage.notes && <p className="mt-1 whitespace-pre-line">{stage.notes}</p>}
                  </div>
                  <div className="flex shrink-0 items-center">
                    <SheetForm title={stage.name} trigger={<Button variant="ghost" size="sm">Update</Button>}>
                      <StageForm stage={stage} canEditDates={staff} />
                    </SheetForm>
                    {staff && <DeleteStageButton id={stage.id} name={stage.name} />}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <div id="logs" className="scroll-mt-4">
          <Suspense fallback={<Skeleton className="h-48 w-full" />}>
            <JobActivity target={{ kind: "project", id: project.id }} user={user} show="logs" />
          </Suspense>
        </div>

        {/* Inspections */}
        <Card id="inspections" className="scroll-mt-4">
          <CardHeader>
            <CardTitle>Inspections ({project.inspections.length})</CardTitle>
            <CardAction>
              <SheetForm
                title="Add inspection"
                trigger={
                  <Button size="sm">
                    <Plus /> Add
                  </Button>
                }
              >
                <InspectionForm projectId={project.id} stages={project.stages} />
              </SheetForm>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col divide-y">
            {project.inspections.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
            {project.inspections.map((insp) => {
              const local = insp.scheduled_at ? isoToOhiLocal(insp.scheduled_at) : null;
              return (
                <div key={insp.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{insp.name}</span>
                      <StatusBadge status={INSPECTION_RESULT[insp.result]} />
                    </p>
                    <p className="text-muted-foreground">
                      {insp.scheduled_at
                        ? `${formatDayLong(insp.scheduled_at)} · ${formatTime(insp.scheduled_at)}`
                        : "Not scheduled"}
                      {insp.stage_id && ` · ${stageName.get(insp.stage_id)}`}
                    </p>
                    {insp.notes && <p className="mt-1 whitespace-pre-line">{insp.notes}</p>}
                  </div>
                  <div className="flex shrink-0 items-center">
                    <SheetForm title="Edit inspection" trigger={<Button variant="ghost" size="sm">Edit</Button>}>
                      <InspectionForm
                        projectId={project.id}
                        stages={project.stages}
                        inspection={{
                          id: insp.id,
                          name: insp.name,
                          stage_id: insp.stage_id,
                          date: local?.date ?? "",
                          time: local?.time ?? "",
                          result: insp.result,
                          notes: insp.notes,
                        }}
                      />
                    </SheetForm>
                    <DeleteInspectionButton id={insp.id} />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Money: office only. */}
        {staff && (
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
            <ProjectFinance projectId={project.id} />
          </Suspense>
        )}

        <div id="files" className="scroll-mt-4">
          <Suspense fallback={<Skeleton className="h-32 w-full" />}>
            <JobActivity target={{ kind: "project", id: project.id }} user={user} show="files" />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
