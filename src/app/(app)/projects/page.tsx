import type { Metadata } from "next";
import { ComingSoon } from "@/components/page/coming-soon";
import { PageHeader } from "@/components/page/page-header";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Projects" };

export default async function Page() {
  await requireRole("admin", "office");
  return (
    <>
      <PageHeader title="Projects" />
      <ComingSoon
        phase="Phase 3"
        items={[
          "Project page: info, stages, inspections, daily logs, change orders, finance, files",
        ]}
      />
    </>
  );
}
