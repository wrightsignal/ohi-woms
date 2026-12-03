import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/page/page-header";
import { requireRole } from "@/lib/auth";
import { formatAddress } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { CustomerList } from "./customer-list";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage() {
  await requireRole("admin", "office");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("id, name, phone, email, sites(name, address_line1, address_line2, city, state, zip)")
    .order("name");
  if (error) throw new Error("Couldn't load customers.");

  const customers = data.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    email: c.email,
    siteCount: c.sites.length,
    siteText: c.sites.map((s) => `${s.name ?? ""} ${formatAddress(s)}`).join(" "),
  }));

  return (
    <>
      <PageHeader
        title="Customers"
        description="Who OHI works for, and their sites."
        actions={
          <Link href="/customers/new" className={buttonVariants()}>
            <Plus /> New customer
          </Link>
        }
      />
      <Card>
        <CardContent>
          <CustomerList customers={customers} />
        </CardContent>
      </Card>
    </>
  );
}
