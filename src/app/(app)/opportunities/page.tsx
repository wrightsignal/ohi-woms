import type { Metadata } from "next";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/page/page-header";
import { requireRole } from "@/lib/auth";
import { ohiToday } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { OpportunityList } from "./opportunity-forms";

export const metadata: Metadata = { title: "Opportunities" };

export default async function OpportunitiesPage() {
  await requireRole("admin", "office");

  const supabase = await createClient();
  const [{ data, error }, { data: customers }] = await Promise.all([
    supabase
      .from("opportunities")
      .select(
        `id, customer_id, customer_name, contact_name, contact_phone, contact_email, job_address,
         description, estimated_value_cents, lead_source, received_on, status,
         converted_service_call_id, service_calls!opportunities_converted_service_call_id_fkey(job_number),
         converted_project_id, projects!opportunities_converted_project_id_fkey(project_number)`,
      )
      .order("received_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("customers").select("id, name").order("name"),
  ]);
  if (error) throw new Error("Couldn't load opportunities.");

  const opportunities = data.map(({ service_calls, projects, ...o }) => ({
    ...o,
    converted_job_number: service_calls?.job_number ?? null,
    converted_project_number: projects?.project_number ?? null,
  }));

  return (
    <>
      <PageHeader title="Opportunities" description="Every lead in one place, so none get lost." />
      <Card>
        <CardContent>
          <OpportunityList opportunities={opportunities} customers={customers ?? []} today={ohiToday()} />
        </CardContent>
      </Card>
    </>
  );
}
