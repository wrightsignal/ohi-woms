import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, Eye, FileText, Mail, Pencil } from "lucide-react";
import { z } from "zod";
import { EmailQuoteForm, type RecipientOption } from "@/app/(app)/quotes/quote-forms";
import { SheetForm } from "@/components/forms/form-kit";
import { StatusBadge } from "@/components/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { CO_BUCKET } from "@/lib/buckets";
import { getChangeOrder } from "@/lib/change-orders";
import { COMPANY } from "@/lib/company";
import { formatDate, formatTime } from "@/lib/format";
import { CHANGE_ORDER_STATUS } from "@/lib/labels";
import { canEditChangeOrder } from "@/lib/rules/change-orders";
import { formatMoney } from "@/lib/rules/money";
import { createClient } from "@/lib/supabase/server";
import { emailChangeOrder } from "../actions";
import {
  ChangeOrderDetailsForm,
  ChangeOrderEditor,
  ChangeOrderStatusButton,
  DeleteChangeOrderButton,
} from "../change-order-forms";

export const metadata: Metadata = { title: "Change order" };

const quantityFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });

/** People the CO could be emailed to: the project's GC contacts first, the GC's other contacts, OHI office staff. */
async function recipientOptions(projectId: string, customerId: string): Promise<RecipientOption[]> {
  const supabase = await createClient();
  const [{ data: onProject }, { data: contacts }, { data: staff }] = await Promise.all([
    supabase.from("project_contacts").select("contact_id").eq("project_id", projectId),
    supabase.from("contacts").select("id, name, title, email").eq("customer_id", customerId).not("email", "is", null).order("name"),
    supabase.from("profiles").select("full_name, email").eq("active", true).in("role", ["admin", "office"]).order("full_name"),
  ]);
  const projectIds = new Set((onProject ?? []).map((p) => p.contact_id));
  const sorted = [...(contacts ?? [])].sort((a, b) => Number(projectIds.has(b.id)) - Number(projectIds.has(a.id)));

  const options: RecipientOption[] = [];
  const add = (email: string | null, name: string, detail: string) => {
    const e = email?.trim().toLowerCase();
    if (e && !options.some((o) => o.email === e)) options.push({ email: e, name, detail });
  };
  for (const c of sorted) add(c.email, c.name, [c.title || "GC contact", projectIds.has(c.id) && "on this project"].filter(Boolean).join(", "));
  for (const p of staff ?? []) add(p.email, p.full_name, COMPANY.name);
  return options;
}

export default async function ChangeOrderPage({ params }: PageProps<"/change-orders/[id]">) {
  await requireRole("admin", "office");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const co = await getChangeOrder(id);
  if (!co) notFound();
  const project = co.project!;
  const editable = canEditChangeOrder(co.status);

  const supabase = await createClient();
  const [recipients, signed] = await Promise.all([
    editable ? recipientOptions(project.id, project.customer!.id) : Promise.resolve([]),
    co.file_path ? supabase.storage.from(CO_BUCKET).createSignedUrl(co.file_path, 60 * 60) : Promise.resolve(null),
  ]);
  const fileUrl = signed?.data?.signedUrl;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <Link
        href={`/projects/${project.id}#change-orders`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="size-4" /> {project.project_number} · {project.name}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{co.co_number}</h1>
            <StatusBadge status={CHANGE_ORDER_STATUS[co.status]} />
            <span className="text-lg font-semibold tabular-nums">{formatMoney(co.amount_cents)}</span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {project.customer!.name}
            {co.gc_co_number && ` · GC CO #${co.gc_co_number}`}
            {co.author && ` · by ${co.author.full_name}`}
            {co.sent_at && ` · sent ${formatDate(co.sent_at)}`}
            {co.approved_at && ` · approved ${formatDate(co.approved_at)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/change-orders/${co.id}/pdf`} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
            <Eye /> View PDF
          </a>
          <a
            href={`/change-orders/${co.id}/pdf?download=1`}
            aria-label="Download PDF"
            className={buttonVariants({ variant: "outline", size: "icon" })}
          >
            <Download />
          </a>
        </div>
      </div>

      {/* What happens next. Emailing is optional; a CO can be approved straight from draft. */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-2">
          {editable && (
            <SheetForm
              title={`Email ${co.co_number}`}
              description="Optional. You can also download the PDF and send it yourself."
              trigger={
                <Button variant={co.status === "draft" ? "default" : "outline"}>
                  <Mail /> {co.status === "sent" ? "Email again" : "Email change order"}
                </Button>
              }
            >
              <EmailQuoteForm
                id={co.id}
                recipients={recipients}
                action={emailChangeOrder}
                what="change order"
                defaultSubject={`Change order ${co.co_number} for ${project.name} from ${COMPANY.name}`}
                defaultMessage={`Hello,\n\nAttached is change order ${co.co_number} for ${project.name}: ${co.description}. Please review and let us know if you approve.\n\nThank you,`}
              />
            </SheetForm>
          )}
          {co.status === "draft" && <ChangeOrderStatusButton id={co.id} status="sent" label="Mark as sent" />}
          {editable && (
            <>
              <ChangeOrderStatusButton
                id={co.id}
                status="approved"
                label="Approve"
                variant={co.status === "sent" ? "default" : "outline"}
                confirm="Mark this change order approved by the GC? Its lines will be locked."
              />
              <ChangeOrderStatusButton
                id={co.id}
                status="rejected"
                label="Reject"
                confirm="Mark this change order rejected by the GC?"
              />
            </>
          )}
          {!editable && co.status !== "draft" && (
            <ChangeOrderStatusButton
              id={co.id}
              status="draft"
              label="Back to draft"
              confirm={
                co.status === "approved"
                  ? "Move this approved change order back to draft? It comes off the approved total until approved again."
                  : "Move this change order back to draft to edit it?"
              }
            />
          )}
          <div className="ml-auto">
            <DeleteChangeOrderButton id={co.id} number={co.co_number} />
          </div>
        </CardContent>
      </Card>

      {editable ? (
        <Card>
          <CardContent>
            <ChangeOrderEditor
              projectId={project.id}
              changeOrderId={co.id}
              defaults={{
                description: co.description,
                gcCoNumber: co.gc_co_number ?? "",
                dueDate: co.due_date ?? "",
                scope: co.scope ?? "",
                notes: co.notes ?? "",
                lines: co.change_order_lines.map((l) => ({
                  description: l.description,
                  quantity: String(Number(l.quantity)),
                  rate: (l.rate_cents / 100).toFixed(2),
                })),
              }}
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex flex-col gap-4">
            <p className="font-medium">{co.description}</p>
            {co.scope && (
              <div>
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Scope of work</p>
                <p className="mt-1 text-sm whitespace-pre-line">{co.scope}</p>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-2 font-medium">Description</th>
                    <th className="py-2 text-right font-medium">Qty</th>
                    <th className="py-2 text-right font-medium">Rate</th>
                    <th className="py-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {co.change_order_lines.map((l) => (
                    <tr key={l.id} className="border-b align-top">
                      <td className="py-2 pr-3">{l.description}</td>
                      <td className="py-2 text-right tabular-nums">{quantityFmt.format(Number(l.quantity))}</td>
                      <td className="py-2 text-right tabular-nums">{formatMoney(l.rate_cents)}</td>
                      <td className="py-2 text-right tabular-nums">{formatMoney(l.amount_cents ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3} className="pt-3 text-right font-medium">
                      Total
                    </td>
                    <td className="pt-3 text-right text-base font-semibold tabular-nums">{formatMoney(co.amount_cents)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="flex flex-wrap justify-between gap-3 text-sm">
              {co.notes ? <p className="whitespace-pre-line">{co.notes}</p> : <span />}
              {co.due_date && <p className="text-muted-foreground">Respond by {formatDate(co.due_date)}</p>}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Office-only details that never print: our cost and the signed copy. */}
      <Card>
        <CardHeader>
          <CardTitle>Cost and signed copy</CardTitle>
          <CardAction>
            <SheetForm
              title={`${co.co_number}: cost and signed copy`}
              trigger={
                <Button variant="outline" size="sm">
                  <Pencil /> Edit
                </Button>
              }
            >
              <ChangeOrderDetailsForm id={co.id} projectId={project.id} costCents={co.cost_cents} fileName={co.file_name} />
            </SheetForm>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-1 text-sm">
          <p>
            Our cost: {co.cost_cents === null ? <span className="text-muted-foreground">not entered</span> : formatMoney(co.cost_cents)}
          </p>
          <p>
            Signed copy:{" "}
            {fileUrl ? (
              <a href={fileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-700 hover:underline">
                <FileText className="size-3.5" /> {co.file_name ?? "File"}
              </a>
            ) : (
              <span className="text-muted-foreground">none yet</span>
            )}
          </p>
        </CardContent>
      </Card>

      {co.change_order_sends.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Emailed</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col divide-y text-sm">
            {co.change_order_sends.map((s) => (
              <div key={s.id} className="py-2 first:pt-0 last:pb-0">
                <p>
                  {formatDate(s.sent_at)} {formatTime(s.sent_at)}
                  {s.sender && <span className="text-muted-foreground"> · by {s.sender.full_name}</span>}
                </p>
                <p className="break-all text-muted-foreground">
                  To {Array.isArray(s.recipients) ? s.recipients.join(", ") : ""}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
