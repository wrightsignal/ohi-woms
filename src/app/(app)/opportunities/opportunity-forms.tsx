"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { ArrowRightCircle, Plus, Search } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Field,
  FormError,
  SheetForm,
  SubmitButton,
  useActionResult,
  useCloseSheet,
} from "@/components/forms/form-kit";
import { formatDate } from "@/lib/format";
import type { ActionState } from "@/lib/forms";
import { LEAD_SOURCES, OPPORTUNITY_STATUS, type OpportunityStatus } from "@/lib/labels";
import { formatMoney } from "@/lib/rules/money";
import { cn } from "@/lib/utils";
import { saveOpportunity, setOpportunityStatus } from "./actions";

export type Opportunity = {
  id: string;
  customer_id: string | null;
  customer_name: string;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  job_address: string | null;
  description: string;
  estimated_value_cents: number | null;
  lead_source: string | null;
  received_on: string;
  status: OpportunityStatus;
  converted_service_call_id: string | null;
  converted_job_number: string | null;
  converted_project_id: string | null;
  converted_project_number: string | null;
};

type CustomerChoice = { id: string; name: string };

export function OpportunityForm({
  opportunity,
  customers,
  today,
}: {
  opportunity?: Opportunity;
  customers: CustomerChoice[];
  today: string;
}) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(saveOpportunity, {} as ActionState);
  useActionResult(state, close);
  const [customerId, setCustomerId] = useState(opportunity?.customer_id ?? "");
  const dollars = opportunity?.estimated_value_cents != null ? (opportunity.estimated_value_cents / 100).toFixed(2) : "";

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-2">
      {opportunity && <input type="hidden" name="id" value={opportunity.id} />}
      <Field label="Saved customer" htmlFor="opp-customer" className="sm:col-span-2" hint="Optional. Leave blank for someone new.">
        <NativeSelect id="opp-customer" name="customer_id" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
          <option value="">Not a saved customer</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      {!customerId && (
        <Field label="Customer or GC name" htmlFor="opp-name" className="sm:col-span-2">
          <Input id="opp-name" name="customer_name" defaultValue={opportunity?.customer_name} required />
        </Field>
      )}
      <Field label="Contact name" htmlFor="opp-contact">
        <Input id="opp-contact" name="contact_name" defaultValue={opportunity?.contact_name ?? ""} />
      </Field>
      <Field label="Contact phone" htmlFor="opp-phone">
        <Input id="opp-phone" name="contact_phone" type="tel" defaultValue={opportunity?.contact_phone ?? ""} />
      </Field>
      <Field label="Contact email" htmlFor="opp-email" className="sm:col-span-2">
        <Input id="opp-email" name="contact_email" type="email" defaultValue={opportunity?.contact_email ?? ""} />
      </Field>
      <Field label="Job address" htmlFor="opp-address" className="sm:col-span-2">
        <Input id="opp-address" name="job_address" defaultValue={opportunity?.job_address ?? ""} />
      </Field>
      <Field label="Description" htmlFor="opp-description" className="sm:col-span-2">
        <Textarea id="opp-description" name="description" defaultValue={opportunity?.description} rows={3} required />
      </Field>
      <Field label="Estimated value ($)" htmlFor="opp-value">
        <Input id="opp-value" name="estimated_value" inputMode="decimal" defaultValue={dollars} placeholder="0.00" />
      </Field>
      <Field label="Lead source" htmlFor="opp-source">
        <Input id="opp-source" name="lead_source" defaultValue={opportunity?.lead_source ?? ""} list="lead-sources" />
        <datalist id="lead-sources">
          {LEAD_SOURCES.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </Field>
      <Field label="Date received" htmlFor="opp-received">
        <Input id="opp-received" name="received_on" type="date" defaultValue={opportunity?.received_on ?? today} required />
      </Field>
      <Field label="Status" htmlFor="opp-status">
        <NativeSelect id="opp-status" name="status" defaultValue={opportunity?.status ?? "new"}>
          {Object.entries(OPPORTUNITY_STATUS).map(([value, s]) => (
            <option key={value} value={value}>
              {s.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div className="sm:col-span-2">
        <FormError state={state} />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton pending={pending}>{opportunity ? "Save" : "Add opportunity"}</SubmitButton>
      </div>
    </form>
  );
}

function StatusSelect({ id, status }: { id: string; status: OpportunityStatus }) {
  const [state, formAction, pending] = useActionState(setOpportunityStatus, {} as ActionState);
  useActionResult(state, undefined, { toastErrors: true });
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <select
        name="status"
        defaultValue={status}
        disabled={pending}
        aria-label="Status"
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className={cn(
          "cursor-pointer rounded px-1.5 py-0.5 text-xs font-medium",
          OPPORTUNITY_STATUS[status].className,
        )}
      >
        {Object.entries(OPPORTUNITY_STATUS).map(([value, s]) => (
          <option key={value} value={value} className="bg-background text-foreground">
            {s.label}
          </option>
        ))}
      </select>
    </form>
  );
}

const FILTERS = {
  open: { label: "Open", match: (s: OpportunityStatus) => s === "new" || s === "quoted" },
  approved: { label: "Approved", match: (s: OpportunityStatus) => s === "approved" },
  lost: { label: "Lost", match: (s: OpportunityStatus) => s === "lost" },
  all: { label: "All", match: () => true },
} as const;

export function OpportunityList({
  opportunities,
  customers,
  today,
}: {
  opportunities: Opportunity[];
  customers: CustomerChoice[];
  today: string;
}) {
  const [filter, setFilter] = useState<keyof typeof FILTERS>("open");
  const [query, setQuery] = useState("");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return opportunities.filter(
      (o) =>
        FILTERS[filter].match(o.status) &&
        (!q ||
          [o.customer_name, o.description, o.contact_name, o.job_address, o.lead_source].some((v) =>
            v?.toLowerCase().includes(q),
          )),
    );
  }, [opportunities, filter, query]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border p-0.5 text-sm">
          {Object.entries(FILTERS).map(([key, f]) => {
            const count = opportunities.filter((o) => f.match(o.status)).length;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key as keyof typeof FILTERS)}
                className={cn("rounded-md px-3 py-1", filter === key && "bg-primary text-primary-foreground")}
              >
                {f.label} <span className="opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-8" aria-label="Search opportunities" />
        </div>
        <div className="ml-auto">
          <SheetForm
            title="New opportunity"
            trigger={
              <Button>
                <Plus /> New opportunity
              </Button>
            }
          >
            <OpportunityForm customers={customers} today={today} />
          </SheetForm>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Received</TableHead>
            <TableHead>Customer / GC</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="text-right">Est. value</TableHead>
            <TableHead className="hidden lg:table-cell">Source</TableHead>
            <TableHead>Status</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((o) => (
            <TableRow key={o.id}>
              <TableCell className="whitespace-nowrap">{formatDate(o.received_on)}</TableCell>
              <TableCell>
                <p className="font-medium">{o.customer_name}</p>
                {o.contact_name && <p className="text-xs text-muted-foreground">{o.contact_name}</p>}
              </TableCell>
              <TableCell className="max-w-xs">
                <p className="truncate" title={o.description}>
                  {o.description}
                </p>
                {o.job_address && <p className="truncate text-xs text-muted-foreground">{o.job_address}</p>}
              </TableCell>
              <TableCell className="text-right whitespace-nowrap">
                {o.estimated_value_cents != null ? formatMoney(o.estimated_value_cents) : ""}
              </TableCell>
              <TableCell className="hidden lg:table-cell">{o.lead_source}</TableCell>
              <TableCell>
                <StatusSelect key={o.status} id={o.id} status={o.status} />
              </TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-1">
                  <SheetForm title="Edit opportunity" trigger={<Button variant="ghost" size="sm">Edit</Button>}>
                    <OpportunityForm opportunity={o} customers={customers} today={today} />
                  </SheetForm>
                  {o.converted_service_call_id ? (
                    <Link href={`/jobs/${o.converted_service_call_id}`} className={buttonVariants({ variant: "link", size: "sm" })}>
                      Job {o.converted_job_number}
                    </Link>
                  ) : o.converted_project_id ? (
                    <Link href={`/projects/${o.converted_project_id}`} className={buttonVariants({ variant: "link", size: "sm" })}>
                      Project {o.converted_project_number}
                    </Link>
                  ) : (
                    o.status !== "lost" && (
                      <Link href={`/opportunities/${o.id}/convert`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                        <ArrowRightCircle /> Convert
                      </Link>
                    )
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
          {shown.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                {opportunities.length === 0 ? "No opportunities yet." : "Nothing here."}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
