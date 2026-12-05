import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/page/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { COMPANY } from "@/lib/company";
import { ohiToday } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { QuoteEditor } from "../../../../quotes/quote-forms";

export const metadata: Metadata = { title: "New quote" };

/** "YYYY-MM-DD" plus n calendar days. */
function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export default async function NewQuotePage({ params }: PageProps<"/jobs/[id]/quotes/new">) {
  await requireRole("admin", "office");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: job } = await supabase
    .from("service_calls")
    .select("id, job_number, issue_description, details, customer:customers(name)")
    .eq("id", id)
    .maybeSingle();
  if (!job) notFound();

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-2">
      <Link href={`/jobs/${job.id}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-4" /> {job.job_number} · {job.issue_description}
      </Link>
      <PageHeader title="New quote" description={job.customer?.name} />
      <Card>
        <CardContent>
          <QuoteEditor
            serviceCallId={job.id}
            defaults={{
              scope: job.issue_description,
              notes: "",
              validUntil: addDays(ohiToday(), COMPANY.quoteValidDays),
              lines: [],
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
