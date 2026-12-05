import { notFound } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { renderQuotePdf } from "@/lib/pdf/quote-pdf";
import { getQuote, quoteFileName, quotePdfData } from "@/lib/quotes";

/** The quote as a PDF, for preview and download. Staff only. ?download=1 saves instead of opening. */
export async function GET(request: Request, ctx: RouteContext<"/quotes/[id]/pdf">) {
  await requireRole("admin", "office");
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) notFound();

  const quote = await getQuote(id);
  if (!quote) notFound();

  const pdf = renderQuotePdf(quotePdfData(quote));
  const download = new URL(request.url).searchParams.has("download");
  const name = quoteFileName(quote.quote_number);

  return new Response(pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
