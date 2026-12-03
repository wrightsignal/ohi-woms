import type { Metadata } from "next";
import { PageHeader } from "@/components/page/page-header";
import { requireRole } from "@/lib/auth";
import { getCustomerOptions, getPeopleOptions } from "@/lib/lookups";
import { NewJobForm } from "../new-job-form";

export const metadata: Metadata = { title: "New service call" };

export default async function NewJobPage({ searchParams }: PageProps<"/jobs/new">) {
  await requireRole("admin", "office");
  const { customer } = await searchParams;
  const [customers, people] = await Promise.all([getCustomerOptions(), getPeopleOptions()]);

  return (
    <>
      <PageHeader title="New service call" />
      <NewJobForm
        customers={customers}
        people={people}
        defaults={{ customerId: typeof customer === "string" ? customer : undefined }}
      />
    </>
  );
}
