import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { ChangeOrderEditor } from "@/app/(app)/change-orders/change-order-forms";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New change order" };

export default async function NewChangeOrderPage({ params }: PageProps<"/projects/[id]/change-orders/new">) {
  await requireRole("admin", "office");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, project_number, name").eq("id", id).maybeSingle();
  if (!project) notFound();

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <Link
        href={`/projects/${project.id}#change-orders`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="size-4" /> {project.project_number} · {project.name}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New change order</h1>
      <Card>
        <CardContent>
          <ChangeOrderEditor
            projectId={project.id}
            defaults={{ description: "", gcCoNumber: "", dueDate: "", scope: "", notes: "", lines: [] }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
