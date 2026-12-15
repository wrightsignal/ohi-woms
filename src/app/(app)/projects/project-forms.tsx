"use client";

import { useActionState, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError, SubmitButton, useActionResult, useCloseSheet } from "@/components/forms/form-kit";
import type { ActionState } from "@/lib/forms";
import {
  INSPECTION_RESULT,
  PROJECT_STATUS,
  STAGE_STATUS,
  type InspectionResult,
  type ProjectStatus,
  type StageStatus,
} from "@/lib/labels";
import type { CustomerOption, PersonOption } from "@/lib/lookups";
import { CustomerSiteFields, type CustomerSiteDefaults } from "../jobs/customer-site-fields";
import {
  addStage,
  createProject,
  deleteInspection,
  deleteStage,
  saveInspection,
  setProjectContacts,
  updateProject,
  updateStage,
} from "./actions";

const empty: ActionState = {};

export type ProjectFieldValues = {
  name?: string;
  job_type?: string | null;
  square_feet?: number | null;
  permit_obtained?: boolean;
  start_date?: string | null;
  end_date?: string | null;
  foreman_id?: string | null;
  pm_id?: string | null;
  crew_ids?: string[];
  notes?: string | null;
};

/** Name, size, dates, permit, foreman, PM and crew. Shared by new and edit. */
function ProjectFields({ people, values = {} }: { people: PersonOption[]; values?: ProjectFieldValues }) {
  const [foremanId, setForemanId] = useState(values.foreman_id ?? "");
  // Anyone with an active login can run, manage or work a project, whatever their position.

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Field label="Project name" htmlFor="name" className="sm:col-span-3">
        <Input id="name" name="name" defaultValue={values.name} required maxLength={200} placeholder="e.g. Vine St Fit-Out" />
      </Field>
      <Field label="Job type" htmlFor="job_type" hint="Fit-out, new build, retail…">
        <Input id="job_type" name="job_type" defaultValue={values.job_type ?? ""} />
      </Field>
      <Field label="Square feet" htmlFor="square_feet">
        <Input id="square_feet" name="square_feet" inputMode="numeric" defaultValue={values.square_feet ?? ""} />
      </Field>
      <label className="flex items-center gap-2 self-end pb-2 text-sm">
        <input
          type="checkbox"
          name="permit_obtained"
          defaultChecked={values.permit_obtained}
          className="size-4 accent-primary"
        />
        Permit obtained
      </label>
      <Field label="Start" htmlFor="start_date">
        <Input id="start_date" name="start_date" type="date" defaultValue={values.start_date ?? ""} />
      </Field>
      <Field label="End" htmlFor="end_date">
        <Input id="end_date" name="end_date" type="date" defaultValue={values.end_date ?? ""} />
      </Field>
      <div />
      <Field label="Foreman" htmlFor="foreman_id">
        <NativeSelect id="foreman_id" name="foreman_id" value={foremanId} onChange={(e) => setForemanId(e.target.value)}>
          <option value="">Not assigned yet</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.detail})
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="PM" htmlFor="pm_id">
        <NativeSelect id="pm_id" name="pm_id" defaultValue={values.pm_id ?? ""}>
          <option value="">None</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.detail})
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div />
      <fieldset className="flex flex-col gap-1.5 sm:col-span-3">
        <legend className="mb-1.5 text-sm font-medium">Crew</legend>
        <p className="mb-1 text-xs text-muted-foreground">People who also see and work this project on their phone.</p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
          {people
            .filter((p) => p.id !== foremanId)
            .map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="crew_ids"
                  value={p.id}
                  defaultChecked={values.crew_ids?.includes(p.id)}
                  className="size-4 accent-primary"
                />
                {p.name}
              </label>
            ))}
        </div>
      </fieldset>
      <Field label="Notes" htmlFor="notes" className="sm:col-span-3">
        <Textarea id="notes" name="notes" defaultValue={values.notes ?? ""} rows={3} />
      </Field>
    </div>
  );
}

export function NewProjectForm({
  customers,
  people,
  defaults = {},
}: {
  customers: CustomerOption[];
  people: PersonOption[];
  defaults?: CustomerSiteDefaults & ProjectFieldValues & { opportunityId?: string };
}) {
  const [state, formAction, pending] = useActionState(createProject, empty);
  return (
    <form action={formAction} className="flex max-w-3xl flex-col gap-6">
      {defaults.opportunityId && <input type="hidden" name="opportunity_id" value={defaults.opportunityId} />}
      <Card>
        <CardHeader>
          <CardTitle>GC & job address</CardTitle>
        </CardHeader>
        <CardContent>
          <CustomerSiteFields customers={customers} defaults={defaults} customerLabel="GC" siteLabel="Address" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>The project</CardTitle>
        </CardHeader>
        <CardContent>
          <ProjectFields people={people} values={defaults} />
        </CardContent>
      </Card>
      <FormError state={state} />
      <div>
        <SubmitButton pending={pending} size="lg" pendingText="Creating…">
          Create project
        </SubmitButton>
      </div>
    </form>
  );
}

export function EditProjectForm({
  project,
  people,
  sites,
}: {
  project: ProjectFieldValues & { id: string; status: ProjectStatus; site_id: string };
  people: PersonOption[];
  sites: { id: string; label: string }[];
}) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(updateProject, empty);
  useActionResult(state, close);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={project.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Status" htmlFor="status">
          <NativeSelect id="status" name="status" defaultValue={project.status}>
            {Object.entries(PROJECT_STATUS).map(([v, s]) => (
              <option key={v} value={v}>
                {s.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Job address" htmlFor="site_id" hint="Add addresses on the GC's customer page.">
          <NativeSelect id="site_id" name="site_id" defaultValue={project.site_id}>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <ProjectFields people={people} values={project} />
      <FormError state={state} />
      <SubmitButton pending={pending}>Save</SubmitButton>
    </form>
  );
}

export function ProjectContactsForm({
  projectId,
  contacts,
  selected,
}: {
  projectId: string;
  contacts: { id: string; name: string; title: string | null }[];
  selected: string[];
}) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(setProjectContacts, empty);
  useActionResult(state, close);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={projectId} />
      {contacts.length === 0 ? (
        <p className="text-sm text-muted-foreground">This GC has no contacts yet. Add them on the GC&apos;s customer page.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {contacts.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="contact_ids"
                value={c.id}
                defaultChecked={selected.includes(c.id)}
                className="size-4 accent-primary"
              />
              {c.name}
              {c.title && <span className="text-muted-foreground">· {c.title}</span>}
            </label>
          ))}
        </div>
      )}
      <FormError state={state} />
      <SubmitButton pending={pending}>Save</SubmitButton>
    </form>
  );
}

export function StageForm({
  stage,
  canEditDates,
}: {
  stage: {
    id: string;
    name: string;
    status: StageStatus;
    percent_complete: number | null;
    notes: string | null;
    start_date: string | null;
    finish_date: string | null;
  };
  canEditDates: boolean;
}) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(updateStage, empty);
  useActionResult(state, close);
  const [status, setStatus] = useState(stage.status);
  const showPercent = status === "in_progress" || status === "blocked";

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={stage.id} />
      {canEditDates && (
        <Field label="Stage name" htmlFor="stage_name">
          <Input id="stage_name" name="name" defaultValue={stage.name} required maxLength={100} />
        </Field>
      )}
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="mb-1.5 text-sm font-medium">Status</legend>
        {(Object.keys(STAGE_STATUS) as StageStatus[]).map((value) => (
          <label
            key={value}
            className={`flex h-11 cursor-pointer items-center justify-center rounded-lg border text-sm font-medium ${status === value ? STAGE_STATUS[value].className : "hover:bg-accent"}`}
          >
            <input
              type="radio"
              name="status"
              value={value}
              checked={status === value}
              onChange={() => setStatus(value)}
              className="sr-only"
            />
            {STAGE_STATUS[value].label}
          </label>
        ))}
      </fieldset>
      {showPercent ? (
        <Field label="% complete" htmlFor="percent_complete">
          <Input
            id="percent_complete"
            name="percent_complete"
            type="number"
            min={0}
            max={100}
            step={5}
            inputMode="numeric"
            defaultValue={stage.percent_complete ?? ""}
          />
        </Field>
      ) : (
        <input type="hidden" name="percent_complete" value="" />
      )}
      {canEditDates ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start" htmlFor="start_date">
            <Input id="start_date" name="start_date" type="date" defaultValue={stage.start_date ?? ""} />
          </Field>
          <Field label="Finish" htmlFor="finish_date">
            <Input id="finish_date" name="finish_date" type="date" defaultValue={stage.finish_date ?? ""} />
          </Field>
        </div>
      ) : null}
      <Field label="Notes" htmlFor="notes">
        <Textarea id="notes" name="notes" defaultValue={stage.notes ?? ""} rows={3} />
      </Field>
      <FormError state={state} />
      <SubmitButton pending={pending}>Save stage</SubmitButton>
    </form>
  );
}

/** Office: add a stage after the last one. */
export function AddStageForm({ projectId }: { projectId: string }) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(addStage, empty);
  useActionResult(state, close);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="project_id" value={projectId} />
      <Field label="Stage name" htmlFor="new_stage_name">
        <Input id="new_stage_name" name="name" required maxLength={100} placeholder="e.g. Low Voltage" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start" htmlFor="new_stage_start">
          <Input id="new_stage_start" name="start_date" type="date" />
        </Field>
        <Field label="Finish" htmlFor="new_stage_finish">
          <Input id="new_stage_finish" name="finish_date" type="date" />
        </Field>
      </div>
      <FormError state={state} />
      <SubmitButton pending={pending}>Add stage</SubmitButton>
    </form>
  );
}

/** Office: remove a stage the project doesn't need. */
export function DeleteStageButton({ id, name }: { id: string; name: string }) {
  const [state, formAction, pending] = useActionState(deleteStage, empty);
  useActionResult(state, undefined, { toastErrors: true });
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(`Remove the "${name}" stage? Its budget and actual cost go with it.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="icon" aria-label={`Remove ${name}`} className="text-destructive" disabled={pending}>
        <Trash2 />
      </Button>
    </form>
  );
}

export function InspectionForm({
  projectId,
  stages,
  inspection,
}: {
  projectId: string;
  stages: { id: string; name: string }[];
  inspection?: {
    id: string;
    name: string;
    stage_id: string | null;
    date: string;
    time: string;
    result: InspectionResult;
    notes: string | null;
  };
}) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(saveInspection, empty);
  useActionResult(state, close);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="project_id" value={projectId} />
      {inspection && <input type="hidden" name="inspection_id" value={inspection.id} />}
      <Field label="Inspection" htmlFor="name">
        <Input id="name" name="name" defaultValue={inspection?.name} required placeholder="e.g. Rough-in, Above ceiling, Final" />
      </Field>
      <Field label="Stage" htmlFor="stage_id">
        <NativeSelect id="stage_id" name="stage_id" defaultValue={inspection?.stage_id ?? ""}>
          <option value="">None</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" htmlFor="date">
          <Input id="date" name="date" type="date" defaultValue={inspection?.date ?? ""} />
        </Field>
        <Field label="Time" htmlFor="time">
          <Input id="time" name="time" type="time" step={900} defaultValue={inspection?.time ?? ""} />
        </Field>
      </div>
      <Field label="Result" htmlFor="result">
        <NativeSelect id="result" name="result" defaultValue={inspection?.result ?? "scheduled"}>
          {Object.entries(INSPECTION_RESULT).map(([v, s]) => (
            <option key={v} value={v}>
              {s.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Notes" htmlFor="notes">
        <Textarea id="notes" name="notes" defaultValue={inspection?.notes ?? ""} rows={3} />
      </Field>
      <FormError state={state} />
      <SubmitButton pending={pending}>{inspection ? "Save inspection" : "Add inspection"}</SubmitButton>
    </form>
  );
}

export function DeleteInspectionButton({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState(deleteInspection, empty);
  useActionResult(state, undefined, { toastErrors: true });
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm("Remove this inspection?")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="icon-sm" aria-label="Remove inspection" disabled={pending}>
        <Trash2 className="text-destructive" />
      </Button>
    </form>
  );
}
