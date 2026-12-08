import { notFound } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { changeOrderFileName, changeOrderPdfData, getChangeOrder } from "@/lib/change-orders";
import { renderQuotePdf } from "@/lib/pdf/quote-pdf";

/** The change order as a PDF, for preview and download. Staff only. ?download=1 saves instead of opening. */
export async function GET(request: Request, ctx: RouteContext<"/change-orders/[id]/pdf">) {
  await requireRole("admin", "office");
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) notFound();

  const co = await getChangeOrder(id);
  if (!co) notFound();

  const pdf = renderQuotePdf(changeOrderPdfData(co));
  const download = new URL(request.url).searchParams.has("download");
  const name = changeOrderFileName(co.project!.project_number, co.co_number);

  return new Response(pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
