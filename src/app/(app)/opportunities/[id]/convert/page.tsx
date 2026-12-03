import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page/page-header";
import { requireRole } from "@/lib/auth";
import { getCustomerOptions, getPeopleOptions } from "@/lib/lookups";
import { createClient } from "@/lib/supabase/server";
import { NewJobForm } from "../../../jobs/new-job-form";

export const metadata: Metadata = { title: "Convert opportunity" };

/** Turns an approved lead into a service call, carrying its details over. */
export default async function ConvertOpportunityPage({ params }: PageProps<"/opportunities/[id]/convert">) {
  await requireRole("admin", "office");
  const { id } = await params;

  const supabase = await createClient();
  const { data: opp } = await supabase
    .from("opportunities")
    .select("id, customer_id, site_id, customer_name, contact_name, contact_phone, contact_email, job_address, description, converted_service_call_id")
    .eq("id", id)
    .maybeSingle();
  if (!opp) notFound();
  if (opp.converted_service_call_id) redirect(`/jobs/${opp.converted_service_call_id}`);

  const [customers, people] = await Promise.all([getCustomerOptions(), getPeopleOptions()]);

  return (
    <>
      <PageHeader
        title="Convert to service call"
        description={`${opp.customer_name}: ${opp.description}`}
        actions={
          <p className="text-sm text-muted-foreground">
            Commercial project? That convert comes in Phase 3. <Link href="/opportunities" className="underline">Back</Link>
          </p>
        }
      />
      <NewJobForm
        customers={customers}
        people={people}
        defaults={{
          opportunityId: opp.id,
          customerId: opp.customer_id ?? undefined,
          siteId: opp.site_id ?? undefined,
          newCustomerName: opp.customer_id ? undefined : opp.customer_name,
          newCustomerPhone: opp.contact_phone ?? undefined,
          newCustomerEmail: opp.contact_email ?? undefined,
          newSiteAddress: opp.job_address ?? undefined,
          issueDescription: opp.description.split("\n")[0].slice(0, 200),
          // Only carry the full text over when it's more than the one-line issue.
          details:
            opp.description.includes("\n") || opp.description.length > 200 ? opp.description : undefined,
          onsiteName: opp.contact_name ?? undefined,
          onsitePhone: opp.contact_phone ?? undefined,
          onsiteEmail: opp.contact_email ?? undefined,
        }}
      />
    </>
  );
}
