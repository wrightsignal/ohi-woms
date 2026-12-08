import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page/page-header";
import { requireRole } from "@/lib/auth";
import { getCustomerOptions, getPeopleOptions } from "@/lib/lookups";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { NewJobForm } from "../../../jobs/new-job-form";
import { NewProjectForm } from "../../../projects/project-forms";

export const metadata: Metadata = { title: "Convert opportunity" };

/** Turns an approved lead into a service call or a commercial project, carrying its details over. */
export default async function ConvertOpportunityPage({
  params,
  searchParams,
}: PageProps<"/opportunities/[id]/convert">) {
  await requireRole("admin", "office");
  const { id } = await params;
  const { as } = await searchParams;
  const asProject = as === "project";

  const supabase = await createClient();
  const { data: opp } = await supabase
    .from("opportunities")
    .select(
      "id, customer_id, site_id, customer_name, contact_name, contact_phone, contact_email, job_address, description, converted_service_call_id, converted_project_id",
    )
    .eq("id", id)
    .maybeSingle();
  if (!opp) notFound();
  if (opp.converted_service_call_id) redirect(`/jobs/${opp.converted_service_call_id}`);
  if (opp.converted_project_id) redirect(`/projects/${opp.converted_project_id}`);

  const [customers, people] = await Promise.all([getCustomerOptions(), getPeopleOptions()]);
  const customerDefaults = {
    customerId: opp.customer_id ?? undefined,
    siteId: opp.site_id ?? undefined,
    newCustomerName: opp.customer_id ? undefined : opp.customer_name,
    newCustomerPhone: opp.contact_phone ?? undefined,
    newCustomerEmail: opp.contact_email ?? undefined,
    newSiteAddress: opp.job_address ?? undefined,
  };
  const firstLine = opp.description.split("\n")[0].slice(0, 200);
  // Only carry the full text over when it's more than the one line.
  const longText = opp.description.includes("\n") || opp.description.length > 200 ? opp.description : undefined;

  const tab = (project: boolean, label: string) => (
    <Link
      href={project ? `/opportunities/${opp.id}/convert?as=project` : `/opportunities/${opp.id}/convert`}
      className={cn(
        "rounded-md px-3 py-1",
        project === asProject ? "bg-primary text-primary-foreground" : "hover:bg-accent",
      )}
    >
      {label}
    </Link>
  );

  return (
    <>
      <PageHeader
        title={asProject ? "Convert to project" : "Convert to service call"}
        description={`${opp.customer_name}: ${opp.description}`}
        actions={
          <Link href="/opportunities" className="text-sm text-muted-foreground underline">
            Back
          </Link>
        }
      />
      <div className="mb-4 inline-flex gap-1 rounded-lg border p-0.5 text-sm">
        {tab(false, "Service call")}
        {tab(true, "Commercial project")}
      </div>
      {asProject ? (
        <NewProjectForm
          key="project"
          customers={customers}
          people={people}
          defaults={{
            ...customerDefaults,
            opportunityId: opp.id,
            name: firstLine.slice(0, 200),
            notes: longText ?? null,
          }}
        />
      ) : (
        <NewJobForm
          key="job"
          customers={customers}
          people={people}
          defaults={{
            ...customerDefaults,
            opportunityId: opp.id,
            issueDescription: firstLine,
            details: longText,
            onsiteName: opp.contact_name ?? undefined,
            onsitePhone: opp.contact_phone ?? undefined,
            onsiteEmail: opp.contact_email ?? undefined,
          }}
        />
      )}
    </>
  );
}
