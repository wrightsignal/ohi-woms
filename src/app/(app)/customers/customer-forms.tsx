"use client";

import { useActionState } from "react";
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
  createCustomer,
  deleteContact,
  deleteSite,
  saveContact,
  saveSite,
  updateCustomer,
} from "./actions";

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  billing_address: string | null;
  notes: string | null;
};

export type SiteValues = {
  id: string;
  name: string | null;
  address_line1: string;
  address_line2: string | null;
  city: string;
  state: string;
  zip: string | null;
  notes: string | null;
};

type Contact = {
  id: string;
  site_id: string | null;
  name: string;
  title: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
};

const empty: ActionState = {};

/** Address inputs. `prefix` lets them sit in a form alongside other fields. */
export function SiteFieldset({
  prefix = "",
  site,
  required = true,
}: {
  prefix?: string;
  site?: Partial<SiteValues>;
  required?: boolean;
}) {
  const id = (name: string) => `${prefix}${name}`;
  return (
    <div className="grid gap-3 sm:grid-cols-6">
      <Field label="Site name (optional)" htmlFor={id("name")} hint='e.g. "Surgery Center"' className="sm:col-span-6">
        <Input id={id("name")} name={id("name")} defaultValue={site?.name ?? ""} />
      </Field>
      <Field label="Street address" htmlFor={id("address_line1")} className="sm:col-span-4">
        <Input
          id={id("address_line1")}
          name={id("address_line1")}
          defaultValue={site?.address_line1 ?? ""}
          autoComplete="address-line1"
          required={required}
        />
      </Field>
      <Field label="Suite / floor" htmlFor={id("address_line2")} className="sm:col-span-2">
        <Input id={id("address_line2")} name={id("address_line2")} defaultValue={site?.address_line2 ?? ""} />
      </Field>
      <Field label="City" htmlFor={id("city")} className="sm:col-span-3">
        <Input id={id("city")} name={id("city")} defaultValue={site?.city ?? ""} required={required} />
      </Field>
      <Field label="State" htmlFor={id("state")} className="sm:col-span-1">
        <Input id={id("state")} name={id("state")} defaultValue={site?.state ?? "OH"} maxLength={2} list="ohi-states" />
        <datalist id="ohi-states">
          <option value="OH" />
          <option value="KY" />
          <option value="IN" />
        </datalist>
      </Field>
      <Field label="ZIP" htmlFor={id("zip")} className="sm:col-span-2">
        <Input id={id("zip")} name={id("zip")} defaultValue={site?.zip ?? ""} inputMode="numeric" />
      </Field>
      <Field label="Site notes" htmlFor={id("notes")} hint="Gate codes, parking, where the panel is…" className="sm:col-span-6">
        <Textarea id={id("notes")} name={id("notes")} defaultValue={site?.notes ?? ""} rows={2} />
      </Field>
    </div>
  );
}

function CustomerFields({ customer }: { customer?: Customer }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Customer name" htmlFor="name" className="sm:col-span-2">
        <Input id="name" name="name" defaultValue={customer?.name} required />
      </Field>
      <Field label="Phone" htmlFor="phone">
        <Input id="phone" name="phone" type="tel" defaultValue={customer?.phone ?? ""} />
      </Field>
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" defaultValue={customer?.email ?? ""} />
      </Field>
      <Field label="Billing address" htmlFor="billing_address" className="sm:col-span-2">
        <Textarea id="billing_address" name="billing_address" defaultValue={customer?.billing_address ?? ""} rows={2} />
      </Field>
      <Field label="Notes" htmlFor="notes" className="sm:col-span-2">
        <Textarea id="notes" name="notes" defaultValue={customer?.notes ?? ""} rows={2} />
      </Field>
    </div>
  );
}

export function NewCustomerForm() {
  const [state, formAction, pending] = useActionState(createCustomer, empty);
  return (
    <form action={formAction} className="flex flex-col gap-6">
      <CustomerFields />
      <div className="flex flex-col gap-3">
        <h2 className="font-medium">First site (optional)</h2>
        <SiteFieldset prefix="site_" required={false} />
      </div>
      <FormError state={state} />
      <div>
        <SubmitButton pending={pending}>Add customer</SubmitButton>
      </div>
    </form>
  );
}

export function EditCustomerForm({ customer }: { customer: Customer }) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(updateCustomer, empty);
  useActionResult(state, close);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={customer.id} />
      <CustomerFields customer={customer} />
      <FormError state={state} />
      <SubmitButton pending={pending}>Save</SubmitButton>
    </form>
  );
}

export function SiteForm({ customerId, site }: { customerId: string; site?: SiteValues }) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(saveSite, empty);
  useActionResult(state, close);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="customer_id" value={customerId} />
      {site && <input type="hidden" name="id" value={site.id} />}
      <SiteFieldset site={site} />
      <FormError state={state} />
      <SubmitButton pending={pending}>{site ? "Save site" : "Add site"}</SubmitButton>
    </form>
  );
}

export function ContactForm({
  customerId,
  sites,
  contact,
}: {
  customerId: string;
  sites: { id: string; label: string }[];
  contact?: Contact;
}) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(saveContact, empty);
  useActionResult(state, close);
  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="customer_id" value={customerId} />
      {contact && <input type="hidden" name="id" value={contact.id} />}
      <Field label="Name" htmlFor="contact-name">
        <Input id="contact-name" name="name" defaultValue={contact?.name} required />
      </Field>
      <Field label="Title" htmlFor="contact-title">
        <Input id="contact-title" name="title" defaultValue={contact?.title ?? ""} placeholder="Facilities manager" />
      </Field>
      <Field label="Phone" htmlFor="contact-phone">
        <Input id="contact-phone" name="phone" type="tel" defaultValue={contact?.phone ?? ""} />
      </Field>
      <Field label="Email" htmlFor="contact-email">
        <Input id="contact-email" name="email" type="email" defaultValue={contact?.email ?? ""} />
      </Field>
      <Field label="Site" htmlFor="contact-site" className="sm:col-span-2" hint="Leave blank if they cover every site.">
        <NativeSelect id="contact-site" name="site_id" defaultValue={contact?.site_id ?? ""}>
          <option value="">All sites</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Notes" htmlFor="contact-notes" className="sm:col-span-2">
        <Textarea id="contact-notes" name="notes" defaultValue={contact?.notes ?? ""} rows={2} />
      </Field>
      <div className="sm:col-span-2">
        <FormError state={state} />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton pending={pending}>{contact ? "Save contact" : "Add contact"}</SubmitButton>
      </div>
    </form>
  );
}

/** A small "Remove" button that asks first. */
export function RemoveButton({
  kind,
  id,
  confirmText,
}: {
  kind: "site" | "contact";
  id: string;
  confirmText: string;
}) {
  const action = kind === "site" ? deleteSite : deleteContact;
  const [state, formAction, pending] = useActionState(action, empty);
  useActionResult(state, undefined, { toastErrors: true });

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(confirmText)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="sm" className="text-destructive" disabled={pending}>
        Remove
      </Button>
    </form>
  );
}
