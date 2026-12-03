import type { Metadata } from "next";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/page/page-header";
import { requireRole } from "@/lib/auth";
import { NewCustomerForm } from "../customer-forms";

export const metadata: Metadata = { title: "New customer" };

export default async function NewCustomerPage() {
  await requireRole("admin", "office");
  return (
    <>
      <PageHeader title="New customer" />
      <Card className="max-w-2xl">
        <CardContent>
          <NewCustomerForm />
        </CardContent>
      </Card>
    </>
  );
}
