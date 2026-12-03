import type { Metadata } from "next";
import { ComingSoon } from "@/components/page/coming-soon";
import { PageHeader } from "@/components/page/page-header";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Calendar" };

export default async function Page() {
  await requireRole("admin", "office", "field");
  return (
    <>
      <PageHeader title="Calendar" />
      <ComingSoon
        phase="Phase 3"
        items={[
          "Week and month views",
          "Projects as bars across their full length; service visits as time blocks",
          "Filter by technician",
        ]}
      />
    </>
  );
}
