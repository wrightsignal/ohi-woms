"use client";

import { useActionState, useState } from "react";
import { Flag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  Field,
  FormError,
  SubmitButton,
  useActionResult,
  useCloseSheet,
} from "@/components/forms/form-kit";
import type { ActionState } from "@/lib/forms";
import {
  COMPLETION_STATUS,
  INVOICING_STATUS,
  QUOTE_STATUS,
  type CompletionStatus,
  type InvoicingStatus,
  type QuoteStatus,
} from "@/lib/labels";
import type { PersonOption } from "@/lib/lookups";
import { cn } from "@/lib/utils";
import {
  addVisit,
  deleteVisit,
  markQuoteNeeded,
  setCompletionStatus,
  setFlag,
  updateServiceCall,
  updateServiceCallFieldNotes,
  updateVisit,
} from "../actions";
import { VisitFields, type VisitDefaults } from "../visit-fields";

const empty: ActionState = {};

/** Big tap targets for the four completion statuses. */
export function StatusButtons({ id, status }: { id: string; status: CompletionStatus }) {
  const [state, formAction, pending] = useActionState(setCompletionStatus, empty);
  useActionResult(state, undefined, { toastErrors: true });

  return (
    <form action={formAction} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <input type="hidden" name="id" value={id} />
      {(Object.keys(COMPLETION_STATUS) as CompletionStatus[]).map((value) => {
        const active = value === status;
        return (
          <button
            key={value}
            type="submit"
            name="completion_status"
            value={value}
            disabled={pending || active}
            aria-pressed={active}
            className={cn(
              "h-11 rounded-lg border text-sm font-medium transition-colors disabled:cursor-default",
              active ? COMPLETION_STATUS[value].className : "hover:bg-accent",
              pending && !active && "opacity-50",
            )}
          >
            {COMPLETION_STATUS[value].label}
          </button>
        );
      })}
    </form>
  );
}

export function QuoteNeededButton({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState(markQuoteNeeded, empty);
  useActionResult(state, undefined, { toastErrors: true });
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="outline" disabled={pending}>
        Needs a quote
      </Button>
    </form>
  );
}

export function FlagControl({ id, flagged, reason }: { id: string; flagged: boolean; reason: string | null }) {
  const [state, formAction, pending] = useActionState(setFlag, empty);
  const [editing, setEditing] = useState(false);
  useActionResult(state, () => setEditing(false), { toastErrors: true });

  if (flagged) {
    return (
      <form action={formAction} className="flex items-center gap-2">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="flagged" value="false" />
        <Button type="submit" variant="outline" disabled={pending}>
          <Flag className="fill-red-600 text-red-600" /> Clear flag
        </Button>
      </form>
    );
  }

  if (!editing) {
    return (
      <Button type="button" variant="outline" onClick={() => setEditing(true)}>
        <Flag /> Flag
      </Button>
    );
  }

  return (
    <form action={formAction} className="flex w-full flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="flagged" value="true" />
      <Input name="flag_reason" defaultValue={reason ?? ""} placeholder="What needs attention?" className="min-w-48 flex-1" autoFocus />
      <Button type="submit" disabled={pending}>
        <Flag /> Flag it
      </Button>
      <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
        Cancel
      </Button>
    </form>
  );
}

type JobForEdit = {
  id: string;
  issue_description: string;
  details: string | null;
  onsite_contact_name: string | null;
  onsite_contact_phone: string | null;
  onsite_contact_email: string | null;
  lead_tech_id: string | null;
  completion_status: CompletionStatus;
  quote_status: QuoteStatus;
  invoicing_status: InvoicingStatus;
};

function OnsiteContactFields({ job }: { job: JobForEdit }) {
  return (
    <>
      <p className="text-sm font-medium sm:col-span-3">On-site contact</p>
      <Field label="Name" htmlFor="onsite_contact_name">
        <Input id="onsite_contact_name" name="onsite_contact_name" defaultValue={job.onsite_contact_name ?? ""} />
      </Field>
      <Field label="Phone" htmlFor="onsite_contact_phone">
        <Input id="onsite_contact_phone" name="onsite_contact_phone" type="tel" defaultValue={job.onsite_contact_phone ?? ""} />
      </Field>
      <Field label="Email" htmlFor="onsite_contact_email">
        <Input id="onsite_contact_email" name="onsite_contact_email" type="email" defaultValue={job.onsite_contact_email ?? ""} />
      </Field>
    </>
  );
}

/** Office: everything editable on the job. */
export function EditJobForm({ job, people }: { job: JobForEdit; people: PersonOption[] }) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(updateServiceCall, empty);
  useActionResult(state, close);

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="id" value={job.id} />
      <Field label="Issue" htmlFor="issue_description" className="sm:col-span-3">
        <Input id="issue_description" name="issue_description" defaultValue={job.issue_description} required maxLength={200} />
      </Field>
      <Field label="Details" htmlFor="details" className="sm:col-span-3">
        <Textarea id="details" name="details" defaultValue={job.details ?? ""} rows={4} />
      </Field>
      <OnsiteContactFields job={job} />
      <Field label="Assigned tech" htmlFor="lead_tech_id" className="sm:col-span-3">
        <NativeSelect id="lead_tech_id" name="lead_tech_id" defaultValue={job.lead_tech_id ?? ""}>
          <option value="">Not assigned</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.detail})
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Completion" htmlFor="completion_status">
        <NativeSelect id="completion_status" name="completion_status" defaultValue={job.completion_status}>
          {Object.entries(COMPLETION_STATUS).map(([v, s]) => (
            <option key={v} value={v}>
              {s.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Quote" htmlFor="quote_status" hint="Updates itself as quotes are made and approved.">
        <NativeSelect id="quote_status" name="quote_status" defaultValue={job.quote_status}>
          {Object.entries(QUOTE_STATUS).map(([v, s]) => (
            <option key={v} value={v}>
              {s.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Invoicing" htmlFor="invoicing_status" hint="Automatic once QuickBooks invoicing arrives (Phase 2).">
        <NativeSelect id="invoicing_status" name="invoicing_status" defaultValue={job.invoicing_status}>
          {Object.entries(INVOICING_STATUS).map(([v, s]) => (
            <option key={v} value={v}>
              {s.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div className="sm:col-span-3">
        <FormError state={state} />
      </div>
      <div className="sm:col-span-3">
        <SubmitButton pending={pending}>Save</SubmitButton>
      </div>
    </form>
  );
}

/** Field: notes and the on-site contact. */
export function FieldNotesForm({ job }: { job: JobForEdit }) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(updateServiceCallFieldNotes, empty);
  useActionResult(state, close);

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="id" value={job.id} />
      <Field label="Details" htmlFor="details" className="sm:col-span-3">
        <Textarea id="details" name="details" defaultValue={job.details ?? ""} rows={5} />
      </Field>
      <OnsiteContactFields job={job} />
      <div className="sm:col-span-3">
        <FormError state={state} />
      </div>
      <div className="sm:col-span-3">
        <SubmitButton pending={pending}>Save</SubmitButton>
      </div>
    </form>
  );
}

/** Schedule a visit, or edit one when `visitId` is given. */
export function VisitForm({
  serviceCallId,
  visitId,
  people,
  defaults,
}: {
  serviceCallId: string;
  visitId?: string;
  people: PersonOption[];
  defaults?: VisitDefaults;
}) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(visitId ? updateVisit : addVisit, empty);
  useActionResult(state, close);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="service_call_id" value={serviceCallId} />
      {visitId && <input type="hidden" name="visit_id" value={visitId} />}
      <VisitFields people={people} defaults={defaults} />
      <FormError state={state} />
      <SubmitButton pending={pending}>{visitId ? "Save visit" : "Schedule visit"}</SubmitButton>
    </form>
  );
}

export function RemoveVisitButton({ visitId }: { visitId: string }) {
  const [state, formAction, pending] = useActionState(deleteVisit, empty);
  useActionResult(state, undefined, { toastErrors: true });
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm("Remove this visit?")) e.preventDefault();
      }}
    >
      <input type="hidden" name="visit_id" value={visitId} />
      <Button type="submit" variant="ghost" size="icon-sm" aria-label="Remove visit" disabled={pending}>
        <Trash2 className="text-destructive" />
      </Button>
    </form>
  );
}
