import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Flag, Mail, MapPin, Pencil, Phone, Plus, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SheetForm } from "@/components/forms/form-kit";
import { StatusBadge } from "@/components/status-badge";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { formatAddress, formatVisitWindow, isoToOhiLocal, telHref } from "@/lib/format";
import { COMPLETION_STATUS, INVOICING_STATUS, QUOTE_STATUS } from "@/lib/labels";
import { getPeopleOptions } from "@/lib/lookups";
import { createClient } from "@/lib/supabase/server";
import { JobActivity } from "./job-activity";
import { JobQuotes } from "./job-quotes";
import {
  EditJobForm,
  FieldNotesForm,
  FlagControl,
  QuoteNeededButton,
  RemoveVisitButton,
  StatusButtons,
  VisitForm,
} from "./job-controls";

export const metadata: Metadata = { title: "Service call" };

/** True once a visit's end time has passed. (This page always renders per request.) */
function hasEnded(endsAt: string): boolean {
  return new Date(endsAt).getTime() < Date.now();
}

export default async function JobPage({ params, searchParams }: PageProps<"/jobs/[id]">) {
  const user = await getCurrentUser();
  const staff = isStaff(user.role);
  const { id } = await params;
  const { visit: visitParam } = await searchParams;

  const supabase = await createClient();
  const { data: job } = await supabase
    .from("service_calls")
    .select(
      `id, job_number, issue_description, details, onsite_contact_name, onsite_contact_phone,
       onsite_contact_email, lead_tech_id, completion_status, quote_status, invoicing_status,
       flagged, flag_reason, created_at,
       customer:customers(id, name, phone),
       site:sites(name, address_line1, address_line2, city, state, zip, notes),
       lead:profiles!service_calls_lead_tech_id_fkey(full_name),
       visits(id, starts_at, ends_at, notes, lead_tech_id,
              lead:profiles!visits_lead_tech_id_fkey(full_name),
              visit_helpers(user_id, profiles(full_name)))`,
    )
    .eq("id", id)
    .order("starts_at", { referencedTable: "visits" })
    .maybeSingle();
  // RLS hides jobs a tech isn't on, so "not found" covers "not yours" too.
  if (!job || !job.customer || !job.site) notFound();

  const people = staff ? await getPeopleOptions() : [];
  const address = formatAddress(job.site);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      {visitParam === "failed" && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          The service call was created, but the visit couldn&apos;t be scheduled. Add it below.
        </p>
      )}

      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{job.job_number}</span>
          <StatusBadge status={COMPLETION_STATUS[job.completion_status]} />
          <StatusBadge status={QUOTE_STATUS[job.quote_status]} />
          {staff && <StatusBadge status={INVOICING_STATUS[job.invoicing_status]} />}
          {job.flagged && (
            <span className="inline-flex items-center gap-1 font-medium text-red-600">
              <Flag className="size-4 fill-red-600" /> {job.flag_reason || "Needs attention"}
            </span>
          )}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{job.issue_description}</h1>
        <p className="text-sm text-muted-foreground">
          {staff ? (
            <Link href={`/customers/${job.customer.id}`} className="hover:underline">
              {job.customer.name}
            </Link>
          ) : (
            job.customer.name
          )}
          {job.site.name && ` · ${job.site.name}`}
          {job.lead && ` · Tech: ${job.lead.full_name}`}
        </p>
      </div>

      {/* Who to find and where: the first thing a tech needs on site. */}
      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">On-site contact</p>
            {job.onsite_contact_name || job.onsite_contact_phone || job.onsite_contact_email ? (
              <>
                {job.onsite_contact_name && (
                  <p className="flex items-center gap-2 font-medium">
                    <User className="size-4" /> {job.onsite_contact_name}
                  </p>
                )}
                {job.onsite_contact_phone && (
                  <a href={telHref(job.onsite_contact_phone)} className="flex items-center gap-2 text-blue-700 hover:underline">
                    <Phone className="size-4" /> {job.onsite_contact_phone}
                  </a>
                )}
                {job.onsite_contact_email && (
                  <a href={`mailto:${job.onsite_contact_email}`} className="flex items-center gap-2 break-all text-blue-700 hover:underline">
                    <Mail className="size-4" /> {job.onsite_contact_email}
                  </a>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">None listed.</p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Address</p>
            <a
              href={`https://maps.google.com/?q=${encodeURIComponent(address)}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-start gap-2 text-blue-700 hover:underline"
            >
              <MapPin className="mt-0.5 size-4 shrink-0" /> {address}
            </a>
            {job.site.notes && <p className="text-sm whitespace-pre-line text-muted-foreground">{job.site.notes}</p>}
          </div>
        </CardContent>
      </Card>

      {/* Status and quick actions */}
      <Card>
        <CardContent className="flex flex-col gap-3">
          <StatusButtons id={job.id} status={job.completion_status} />
          <div className="flex flex-wrap gap-2">
            {job.quote_status === "no_quote" && <QuoteNeededButton id={job.id} />}
            <FlagControl id={job.id} flagged={job.flagged} reason={job.flag_reason} />
            <div className="ml-auto">
              <SheetForm
                title={staff ? "Edit service call" : "Edit notes"}
                trigger={
                  <Button variant="outline">
                    <Pencil /> Edit
                  </Button>
                }
              >
                {staff ? <EditJobForm job={job} people={people} /> : <FieldNotesForm job={job} />}
              </SheetForm>
            </div>
          </div>
        </CardContent>
      </Card>

      {job.details && (
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="text-sm whitespace-pre-line">{job.details}</CardContent>
        </Card>
      )}

      {/* Visits */}
      <Card>
        <CardHeader>
          <CardTitle>Visits ({job.visits.length})</CardTitle>
          {staff && (
            <CardAction>
              <SheetForm
                title="Schedule a visit"
                trigger={
                  <Button size="sm">
                    <Plus /> Schedule visit
                  </Button>
                }
              >
                <VisitForm
                  serviceCallId={job.id}
                  people={people}
                  defaults={{ leadTechId: job.lead_tech_id }}
                />
              </SheetForm>
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="flex flex-col divide-y">
          {job.visits.length === 0 && <p className="text-sm text-muted-foreground">Nothing scheduled yet.</p>}
          {job.visits.map((visit) => {
            const past = hasEnded(visit.ends_at);
            const helpers = visit.visit_helpers.map((h) => h.profiles?.full_name).filter(Boolean);
            const start = isoToOhiLocal(visit.starts_at);
            const end = isoToOhiLocal(visit.ends_at);
            return (
              <div key={visit.id} className={`flex items-start gap-3 py-3 first:pt-0 last:pb-0 ${past ? "opacity-60" : ""}`}>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">{formatVisitWindow(visit.starts_at, visit.ends_at)}</p>
                  <p className="text-muted-foreground">
                    {visit.lead?.full_name}
                    {helpers.length > 0 && ` + ${helpers.join(", ")}`}
                  </p>
                  {visit.notes && <p className="mt-1 whitespace-pre-line">{visit.notes}</p>}
                </div>
                {staff && (
                  <div className="flex shrink-0 items-center">
                    <SheetForm title="Edit visit" trigger={<Button variant="ghost" size="sm">Edit</Button>}>
                      <VisitForm
                        serviceCallId={job.id}
                        visitId={visit.id}
                        people={people}
                        defaults={{
                          date: start.date,
                          start: start.time,
                          end: end.time,
                          leadTechId: visit.lead_tech_id,
                          helperIds: visit.visit_helpers.map((h) => h.user_id),
                          notes: visit.notes,
                        }}
                      />
                    </SheetForm>
                    <RemoveVisitButton visitId={visit.id} />
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Money: office only. */}
      {staff && (
        <Suspense fallback={<Skeleton className="h-24 w-full" />}>
          <JobQuotes serviceCallId={job.id} />
        </Suspense>
      )}

      <Suspense fallback={<Skeleton className="h-48 w-full" />}>
        <JobActivity target={{ kind: "service_call", id: job.id }} user={user} />
      </Suspense>
    </div>
  );
}
