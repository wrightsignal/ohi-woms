"use client";

import { useActionState, useState } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError, SubmitButton } from "@/components/forms/form-kit";
import type { ActionState } from "@/lib/forms";
import type { CustomerOption, PersonOption } from "@/lib/lookups";
import { createServiceCall } from "./actions";
import { CustomerSiteFields, type CustomerSiteDefaults } from "./customer-site-fields";
import { VisitFields } from "./visit-fields";

export type NewJobDefaults = CustomerSiteDefaults & {
  issueDescription?: string;
  details?: string;
  onsiteName?: string;
  onsitePhone?: string;
  onsiteEmail?: string;
  opportunityId?: string;
};

export function NewJobForm({
  customers,
  people,
  defaults = {},
}: {
  customers: CustomerOption[];
  people: PersonOption[];
  defaults?: NewJobDefaults;
}) {
  const [state, formAction, pending] = useActionState(createServiceCall, {} as ActionState);
  const [leadTechId, setLeadTechId] = useState("");
  const [scheduleNow, setScheduleNow] = useState(false);

  return (
    <form action={formAction} className="flex max-w-3xl flex-col gap-6">
      {defaults.opportunityId && <input type="hidden" name="opportunity_id" value={defaults.opportunityId} />}

      <Card>
        <CardHeader>
          <CardTitle>Customer & site</CardTitle>
        </CardHeader>
        <CardContent>
          <CustomerSiteFields customers={customers} defaults={defaults} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>The job</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <Field label="Issue" htmlFor="issue_description" hint='Short, e.g. "No AC on lower lobby"' className="sm:col-span-3">
            <Input id="issue_description" name="issue_description" defaultValue={defaults.issueDescription} required maxLength={200} />
          </Field>
          <Field label="Details" htmlFor="details" className="sm:col-span-3">
            <Textarea id="details" name="details" defaultValue={defaults.details} rows={3} />
          </Field>
          <p className="text-sm font-medium sm:col-span-3">On-site contact (who the tech asks for)</p>
          <Field label="Name" htmlFor="onsite_contact_name">
            <Input id="onsite_contact_name" name="onsite_contact_name" defaultValue={defaults.onsiteName} />
          </Field>
          <Field label="Phone" htmlFor="onsite_contact_phone">
            <Input id="onsite_contact_phone" name="onsite_contact_phone" type="tel" defaultValue={defaults.onsitePhone} />
          </Field>
          <Field label="Email" htmlFor="onsite_contact_email">
            <Input id="onsite_contact_email" name="onsite_contact_email" type="email" defaultValue={defaults.onsiteEmail} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Dispatch</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field label="Assigned tech" htmlFor="lead_tech_id" hint="Can be left blank and assigned later.">
            <NativeSelect id="lead_tech_id" name="lead_tech_id" value={leadTechId} onChange={(e) => setLeadTechId(e.target.value)}>
              <option value="">Not assigned yet</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.detail})
                </option>
              ))}
            </NativeSelect>
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={scheduleNow}
              onChange={(e) => setScheduleNow(e.target.checked)}
              disabled={!leadTechId}
              className="size-4 accent-primary"
            />
            Schedule the first visit now {!leadTechId && <span className="text-muted-foreground">(pick a tech first)</span>}
          </label>
          {scheduleNow && leadTechId && <VisitFields people={people} leadTechId={leadTechId} showLead={false} />}
        </CardContent>
      </Card>

      <FormError state={state} />
      <div>
        <SubmitButton pending={pending} size="lg" pendingText="Creating…">
          Create service call
        </SubmitButton>
      </div>
    </form>
  );
}
