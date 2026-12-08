import "server-only";
import { formatAddress } from "@/lib/format";
import type { QuotePdfData } from "@/lib/pdf/quote-pdf";
import { createClient } from "@/lib/supabase/server";

const CHANGE_ORDER_SELECT = `
  id, co_number, status, description, gc_co_number, scope, notes, due_date, amount_cents,
  cost_cents, file_path, file_name, sent_at, approved_at, created_at, project_id,
  author:profiles(full_name),
  change_order_lines(id, position, description, quantity, rate_cents, amount_cents),
  change_order_sends(id, sent_at, recipients, subject, sender:profiles(full_name)),
  project:projects(
    id, project_number, name, customer_id,
    customer:customers(id, name, billing_address),
    site:sites(name, address_line1, address_line2, city, state, zip)
  )`;

/** A change order with its lines, send history, project, GC and site. Null if missing or not allowed. */
export async function getChangeOrder(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("change_orders")
    .select(CHANGE_ORDER_SELECT)
    .eq("id", id)
    .order("position", { referencedTable: "change_order_lines" })
    .order("sent_at", { referencedTable: "change_order_sends", ascending: false })
    .maybeSingle();
  if (error) throw new Error("Couldn't load the change order.");
  if (!data?.project?.customer || !data.project.site) return null;
  return data;
}

export type ChangeOrderDetail = NonNullable<Awaited<ReturnType<typeof getChangeOrder>>>;

/** What the PDF needs. `asSent` prints it as final even if still a draft. */
export function changeOrderPdfData(co: ChangeOrderDetail, { asSent = false } = {}): QuotePdfData {
  const project = co.project!;
  return {
    kind: "change_order",
    quoteNumber: co.co_number,
    isDraft: co.status === "draft" && !asSent,
    date: co.sent_at ?? new Date().toISOString(),
    validUntil: co.due_date,
    customerName: project.customer!.name,
    billingAddress: project.customer!.billing_address,
    siteLabel: project.name,
    siteAddress: formatAddress(project.site!),
    jobNumber: project.project_number,
    extraRows: [["GC CO #", co.gc_co_number]],
    scope: [co.description, co.scope].filter(Boolean).join("\n\n"),
    notes: co.notes,
    lines: co.change_order_lines.map((l) => ({
      description: l.description,
      quantity: Number(l.quantity),
      rate: l.rate_cents,
      amount: l.amount_cents ?? 0,
    })),
    subtotal: co.amount_cents,
    preparedBy: co.author?.full_name ?? null,
  };
}

/** "OHI-26-P-001-CO-001.pdf" */
export function changeOrderFileName(projectNumber: string, coNumber: string): string {
  return `OHI-${projectNumber}-${coNumber}.pdf`.replace(/[^\w.-]/g, "");
}
