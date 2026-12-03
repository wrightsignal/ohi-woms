import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, MapPin, Pencil, Phone, Plus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SheetForm } from "@/components/forms/form-kit";
import { PageHeader } from "@/components/page/page-header";
import { StatusBadge } from "@/components/status-badge";
import { requireRole } from "@/lib/auth";
import { formatAddress, formatDate, telHref } from "@/lib/format";
import { COMPLETION_STATUS } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import { ContactForm, EditCustomerForm, RemoveButton, SiteForm } from "../customer-forms";

export const metadata: Metadata = { title: "Customer" };

const siteLabel = (s: { name: string | null; address_line1: string }) => s.name?.trim() || s.address_line1;

export default async function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  await requireRole("admin", "office");
  const { id } = await params;

  const supabase = await createClient();
  const { data: customer } = await supabase
    .from("customers")
    .select(
      `id, name, phone, email, billing_address, notes,
       sites(id, name, address_line1, address_line2, city, state, zip, notes),
       contacts(id, site_id, name, title, phone, email, notes)`,
    )
    .eq("id", id)
    .order("name", { referencedTable: "sites" })
    .order("name", { referencedTable: "contacts" })
    .maybeSingle();
  if (!customer) notFound();

  const { data: jobs } = await supabase
    .from("service_call_list")
    .select("id, job_number, site_label, issue_description, completion_status, created_at")
    .eq("customer_id", id)
    .order("created_at", { ascending: false })
    .limit(25);

  const siteOptions = customer.sites.map((s) => ({ id: s.id, label: siteLabel(s) }));
  const siteById = new Map(siteOptions.map((s) => [s.id, s.label]));

  return (
    <>
      <PageHeader
        title={customer.name}
        description={[customer.phone, customer.email].filter(Boolean).join(" · ") || undefined}
        actions={
          <div className="flex gap-2">
            <SheetForm
              title="Edit customer"
              trigger={
                <Button variant="outline">
                  <Pencil /> Edit
                </Button>
              }
            >
              <EditCustomerForm customer={customer} />
            </SheetForm>
            <Link href={`/jobs/new?customer=${customer.id}`} className={buttonVariants()}>
              <Plus /> New service call
            </Link>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Sites</CardTitle>
            <CardAction>
              <SheetForm
                title="Add a site"
                trigger={
                  <Button variant="outline" size="sm">
                    <Plus /> Add site
                  </Button>
                }
              >
                <SiteForm customerId={customer.id} />
              </SheetForm>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col divide-y">
            {customer.sites.length === 0 && (
              <p className="text-sm text-muted-foreground">No sites yet. Add one before creating a job.</p>
            )}
            {customer.sites.map((site) => (
              <div key={site.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 text-sm">
                  {site.name && <p className="font-medium">{site.name}</p>}
                  <a
                    href={`https://maps.google.com/?q=${encodeURIComponent(formatAddress(site))}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-muted-foreground hover:underline"
                  >
                    <MapPin className="size-3.5 shrink-0" /> {formatAddress(site)}
                  </a>
                  {site.notes && <p className="mt-1 whitespace-pre-line text-muted-foreground">{site.notes}</p>}
                </div>
                <div className="flex shrink-0">
                  <SheetForm title="Edit site" trigger={<Button variant="ghost" size="sm">Edit</Button>}>
                    <SiteForm customerId={customer.id} site={site} />
                  </SheetForm>
                  <RemoveButton kind="site" id={site.id} confirmText={`Remove ${siteLabel(site)}?`} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Contacts</CardTitle>
            <CardAction>
              <SheetForm
                title="Add a contact"
                trigger={
                  <Button variant="outline" size="sm">
                    <Plus /> Add contact
                  </Button>
                }
              >
                <ContactForm customerId={customer.id} sites={siteOptions} />
              </SheetForm>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col divide-y">
            {customer.contacts.length === 0 && <p className="text-sm text-muted-foreground">No contacts yet.</p>}
            {customer.contacts.map((contact) => (
              <div key={contact.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 text-sm">
                  <p className="font-medium">
                    {contact.name}
                    {contact.title && <span className="font-normal text-muted-foreground"> · {contact.title}</span>}
                  </p>
                  <p className="text-muted-foreground">
                    {contact.site_id ? siteById.get(contact.site_id) : "All sites"}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                    {contact.phone && (
                      <a href={telHref(contact.phone)} className="flex items-center gap-1 hover:underline">
                        <Phone className="size-3.5" /> {contact.phone}
                      </a>
                    )}
                    {contact.email && (
                      <a href={`mailto:${contact.email}`} className="flex items-center gap-1 hover:underline">
                        <Mail className="size-3.5" /> {contact.email}
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0">
                  <SheetForm title="Edit contact" trigger={<Button variant="ghost" size="sm">Edit</Button>}>
                    <ContactForm customerId={customer.id} sites={siteOptions} contact={contact} />
                  </SheetForm>
                  <RemoveButton kind="contact" id={contact.id} confirmText={`Remove ${contact.name}?`} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {(customer.billing_address || customer.notes) && (
          <Card>
            <CardHeader>
              <CardTitle>Billing & notes</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm whitespace-pre-line">
              {customer.billing_address && <p>{customer.billing_address}</p>}
              {customer.notes && <p className="text-muted-foreground">{customer.notes}</p>}
            </CardContent>
          </Card>
        )}

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Service calls</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col divide-y">
            {(jobs ?? []).length === 0 && <p className="text-sm text-muted-foreground">No service calls yet.</p>}
            {(jobs ?? []).map((job) => (
              <Link
                key={job.id}
                href={`/jobs/${job.id}`}
                className="flex items-center gap-3 py-2 text-sm hover:bg-accent/50"
              >
                <span className="w-16 font-medium">{job.job_number}</span>
                <span className="hidden w-40 truncate text-muted-foreground sm:block">{job.site_label}</span>
                <span className="min-w-0 flex-1 truncate">{job.issue_description}</span>
                {job.completion_status && <StatusBadge status={COMPLETION_STATUS[job.completion_status]} />}
                <span className="hidden w-16 text-right text-muted-foreground sm:block">{formatDate(job.created_at)}</span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
