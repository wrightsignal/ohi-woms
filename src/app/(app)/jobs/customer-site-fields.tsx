"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Field } from "@/components/forms/form-kit";
import type { CustomerOption } from "@/lib/lookups";
import { SiteFieldset } from "../customers/customer-forms";

/** Lowercase a label for mid-sentence use, but leave acronyms like "GC" alone. */
const lower = (s: string) => (s === s.toUpperCase() ? s : s.toLowerCase());

export type CustomerSiteDefaults = {
  customerId?: string;
  siteId?: string;
  newCustomerName?: string;
  newCustomerPhone?: string;
  newCustomerEmail?: string;
  newSiteAddress?: string;
};

export function Toggle({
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

/**
 * Pick a saved customer and site, or type new ones. Field names match
 * resolveCustomerAndSite() on the server.
 */
export function CustomerSiteFields({
  customers,
  defaults = {},
  customerLabel = "Customer",
  siteLabel = "Site",
}: {
  customers: CustomerOption[];
  defaults?: CustomerSiteDefaults;
  customerLabel?: string;
  siteLabel?: string;
}) {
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

  return (
    <div className="flex flex-col gap-4">
      <Toggle
        name="customer_mode"
        value={customerMode}
        onChange={(v) => setCustomerMode(v as "existing" | "new")}
        options={[
          { value: "existing", label: `Existing ${lower(customerLabel)}` },
          { value: "new", label: `New ${lower(customerLabel)}` },
        ]}
      />

      {customerMode === "existing" ? (
        <Field label={customerLabel} htmlFor="customer_id">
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
            <option value="">Pick one</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={`${customerLabel} name`} htmlFor="new_customer_name">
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
                { value: "existing", label: `Saved ${lower(siteLabel)}` },
                { value: "new", label: `New ${lower(siteLabel)}` },
              ]}
            />
          )}
          {siteMode === "existing" ? (
            <Field label={siteLabel} htmlFor="site_id">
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
    </div>
  );
}
