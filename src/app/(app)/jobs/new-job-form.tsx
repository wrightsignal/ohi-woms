"use client";

import { useActionState, useState } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError, SubmitButton } from "@/components/forms/form-kit";
import type { ActionState } from "@/lib/forms";
import type { CustomerOption, PersonOption } from "@/lib/lookups";
import { SiteFieldset } from "../customers/customer-forms";
import { createServiceCall } from "./actions";
import { VisitFields } from "./visit-fields";

export type NewJobDefaults = {
  customerId?: string;
  siteId?: string;
  newCustomerName?: string;
  newCustomerPhone?: string;
  newCustomerEmail?: string;
  newSiteAddress?: string;
  issueDescription?: string;
  details?: string;
  onsiteName?: string;
  onsitePhone?: string;
  onsiteEmail?: string;
  opportunityId?: string;
};

function Toggle({
  name,
  value,
  onChange,
  options,
}: {
  name: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string; disabled?: boolean }[];
}) {
  return (
    <div className="inline-flex rounded-lg border p-0.5 text-sm">
      {options.map((o) => (
        <label
          key={o.value}
          className={`cursor-pointer rounded-md px-3 py-1 ${value === o.value ? "bg-primary text-primary-foreground" : ""} ${o.disabled ? "pointer-events-none opacity-40" : ""}`}
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            disabled={o.disabled}
            className="sr-only"
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}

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

  const startExisting = Boolean(defaults.customerId) || !defaults.newCustomerName;
  const [customerMode, setCustomerMode] = useState<"existing" | "new">(startExisting ? "existing" : "new");
  const [customerId, setCustomerId] = useState(defaults.customerId ?? "");
  const customer = customers.find((c) => c.id === customerId);
  const sites = customerMode === "existing" ? (customer?.sites ?? []) : [];

  const [siteChoice, setSiteChoice] = useState<"existing" | "new" | null>(null);
  const [siteId, setSiteId] = useState(defaults.siteId ?? "");
  // With no saved sites there's nothing to pick, so it's a new site.
  const siteMode = sites.length === 0 ? "new" : (siteChoice ?? "existing");
  const selectedSiteId = sites.some((s) => s.id === siteId) ? siteId : (sites[0]?.id ?? "");

  const [leadTechId, setLeadTechId] = useState("");
  const [scheduleNow, setScheduleNow] = useState(false);

  return (
    <form action={formAction} className="flex max-w-3xl flex-col gap-6">
      {defaults.opportunityId && <input type="hidden" name="opportunity_id" value={defaults.opportunityId} />}

      <Card>
        <CardHeader>
          <CardTitle>Customer & site</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Toggle
            name="customer_mode"
            value={customerMode}
            onChange={(v) => setCustomerMode(v as "existing" | "new")}
            options={[
              { value: "existing", label: "Existing customer" },
              { value: "new", label: "New customer" },
            ]}
          />

          {customerMode === "existing" ? (
            <Field label="Customer" htmlFor="customer_id">
              <NativeSelect
                id="customer_id"
                name="customer_id"
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  setSiteChoice(null);
                  setSiteId("");
                }}
                required
              >
                <option value="">Pick a customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Customer name" htmlFor="new_customer_name">
                <Input id="new_customer_name" name="new_customer_name" defaultValue={defaults.newCustomerName} required />
              </Field>
              <Field label="Phone" htmlFor="new_customer_phone">
                <Input id="new_customer_phone" name="new_customer_phone" type="tel" defaultValue={defaults.newCustomerPhone} />
              </Field>
              <Field label="Email" htmlFor="new_customer_email">
                <Input id="new_customer_email" name="new_customer_email" type="email" defaultValue={defaults.newCustomerEmail} />
              </Field>
            </div>
          )}

          {(customerMode === "new" || customerId) && (
            <>
              <input type="hidden" name="site_mode" value={siteMode} />
              {sites.length > 0 && (
                <Toggle
                  name="site_mode_toggle"
                  value={siteMode}
                  onChange={(v) => setSiteChoice(v as "existing" | "new")}
                  options={[
                    { value: "existing", label: "Saved site" },
                    { value: "new", label: "New site" },
                  ]}
                />
              )}
              {siteMode === "existing" ? (
                <Field label="Site" htmlFor="site_id">
                  <NativeSelect id="site_id" name="site_id" value={selectedSiteId} onChange={(e) => setSiteId(e.target.value)}>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label === s.address ? s.address : `${s.label} · ${s.address}`}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              ) : (
                <SiteFieldset prefix="site_" site={{ address_line1: defaults.newSiteAddress }} />
              )}
            </>
          )}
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
