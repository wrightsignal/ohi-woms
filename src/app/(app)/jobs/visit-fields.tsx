"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/forms/form-kit";
import type { PersonOption } from "@/lib/lookups";

export type VisitDefaults = {
  date?: string;
  start?: string;
  end?: string;
  leadTechId?: string | null;
  helperIds?: string[];
  notes?: string | null;
};

const DEFAULT_LENGTH_MINUTES = 120;

function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * Date, start/end time, who's going and helpers. Field names match parseVisit().
 * Pass `leadTechId` to control the lead from outside (the new-job form does).
 */
export function VisitFields({
  people,
  defaults = {},
  required = true,
  leadTechId,
  showLead = true,
}: {
  people: PersonOption[];
  defaults?: VisitDefaults;
  required?: boolean;
  leadTechId?: string;
  showLead?: boolean;
}) {
  const [start, setStart] = useState(defaults.start ?? "");
  const [end, setEnd] = useState(defaults.end ?? "");
  const [lead, setLead] = useState(defaults.leadTechId ?? "");
  const effectiveLead = leadTechId ?? lead;

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Field label="Date" htmlFor="visit_date">
        <Input id="visit_date" name="visit_date" type="date" defaultValue={defaults.date} required={required} />
      </Field>
      <Field label="Start" htmlFor="visit_start">
        <Input
          id="visit_start"
          name="visit_start"
          type="time"
          step={900}
          value={start}
          required={required}
          onChange={(e) => {
            const next = e.target.value;
            setStart(next);
            // Default to a 2-hour visit, and keep the end after the start.
            if (next && (!end || end <= next)) setEnd(addMinutes(next, DEFAULT_LENGTH_MINUTES));
          }}
        />
      </Field>
      <Field label="End" htmlFor="visit_end">
        <Input
          id="visit_end"
          name="visit_end"
          type="time"
          step={900}
          value={end}
          required={required}
          onChange={(e) => setEnd(e.target.value)}
        />
      </Field>

      {showLead ? (
        <Field label="Lead tech" htmlFor="visit_lead_tech_id" className="sm:col-span-3">
          <NativeSelect
            id="visit_lead_tech_id"
            name="visit_lead_tech_id"
            value={lead}
            onChange={(e) => setLead(e.target.value)}
            required={required}
          >
            <option value="">Pick who&apos;s going</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.detail})
              </option>
            ))}
          </NativeSelect>
        </Field>
      ) : (
        <input type="hidden" name="visit_lead_tech_id" value={effectiveLead} />
      )}

      <fieldset className="flex flex-col gap-1.5 sm:col-span-3">
        <legend className="mb-1.5 text-sm font-medium">Helpers</legend>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
          {people
            .filter((p) => p.id !== effectiveLead)
            .map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="helper_ids"
                  value={p.id}
                  defaultChecked={defaults.helperIds?.includes(p.id)}
                  className="size-4 accent-primary"
                />
                {p.name}
              </label>
            ))}
        </div>
      </fieldset>

      <Field label="Visit notes" htmlFor="visit_notes" className="sm:col-span-3">
        <Textarea id="visit_notes" name="visit_notes" defaultValue={defaults.notes ?? ""} rows={2} />
      </Field>
    </div>
  );
}
