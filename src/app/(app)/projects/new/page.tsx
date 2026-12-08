import type { Metadata } from "next";
import { PageHeader } from "@/components/page/page-header";
import { requireRole } from "@/lib/auth";
import { getCustomerOptions, getPeopleOptions } from "@/lib/lookups";
import { NewProjectForm } from "../project-forms";

export const metadata: Metadata = { title: "New project" };

export default async function NewProjectPage({ searchParams }: PageProps<"/projects/new">) {
  await requireRole("admin", "office");
  const { customer } = await searchParams;
  const [customers, people] = await Promise.all([getCustomerOptions(), getPeopleOptions()]);

  return (
    <>
      <PageHeader title="New project" description="Six stages are added automatically. Set their dates after." />
      <NewProjectForm
        customers={customers}
        people={people}
        defaults={{ customerId: typeof customer === "string" ? customer : undefined }}
      />
    </>
  );
}
