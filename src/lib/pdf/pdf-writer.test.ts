import { describe, expect, it } from "vitest";
import { encodeWinAnsi, PdfDocument, textWidth, wrapText } from "./pdf-writer";
import { renderQuotePdf, type QuotePdfData } from "./quote-pdf";

const latin1 = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join("");

/** Checks the cross-reference table points at each object, the way a PDF reader does. */
function expectValidStructure(file: string) {
  expect(file.startsWith("%PDF-1.4\n")).toBe(true);
  expect(file.endsWith("%%EOF\n")).toBe(true);

  const startxref = Number(file.match(/startxref\n(\d+)\n%%EOF\n$/)![1]);
  expect(file.slice(startxref, startxref + 4)).toBe("xref");

  const [, count] = file.slice(startxref).match(/^xref\n0 (\d+)\n/)!;
  const entries = file.slice(startxref).split("\n").slice(3, 3 + Number(count) - 1);
  entries.forEach((entry, i) => {
    expect(entry).toMatch(/^\d{10} 00000 n $/);
    const offset = Number(entry.slice(0, 10));
    expect(file.slice(offset).startsWith(`${i + 1} 0 obj\n`)).toBe(true);
  });

  // Each stream's /Length matches its data.
  for (const m of file.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
    const start = m.index! + m[0].length;
    expect(file.slice(start + Number(m[1]), start + Number(m[1]) + 10)).toBe("\nendstream");
  }
}

describe("textWidth", () => {
  it("uses Helvetica metrics", () => {
    // "Hi": H 722 + i 222 = 944 units; at 10pt = 9.44pt
    expect(textWidth("Hi", 10)).toBeCloseTo(9.44);
    // Bold i is wider (278)
    expect(textWidth("Hi", 10, true)).toBeCloseTo(10);
  });
});

describe("wrapText", () => {
  it("breaks at spaces to fit the width", () => {
    const lines = wrapText("Replace the main breaker panel in the mechanical room", 120, 10);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(textWidth(line, 10)).toBeLessThanOrEqual(120);
    expect(lines.join(" ")).toBe("Replace the main breaker panel in the mechanical room");
  });

  it("keeps the writer's line breaks", () => {
    expect(wrapText("One\nTwo", 500, 10)).toEqual(["One", "Two"]);
  });

  it("cuts a word too long for one line", () => {
    const lines = wrapText("x".repeat(200), 100, 10);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join("")).toBe("x".repeat(200));
  });
});

describe("encodeWinAnsi", () => {
  it("maps smart quotes and dashes, and replaces what Helvetica can't show", () => {
    expect(encodeWinAnsi("“OK” – 3½\u{1F600}")).toBe("\x93OK\x94 \x96 3\xBD?");
  });
});

describe("PdfDocument", () => {
  it("writes a well-formed file with escaped text", () => {
    const pdf = new PdfDocument();
    pdf.text(48, 48, "Panel (main) \\ sub");
    pdf.addPage();
    pdf.text(48, 48, "Page two");
    const file = latin1(pdf.toBytes({ title: "Test" }));

    expectValidStructure(file);
    expect(file).toContain("(Panel \\(main\\) \\\\ sub) Tj");
    expect(file).toContain("/Count 2");
  });
});

describe("renderQuotePdf", () => {
  const quote: QuotePdfData = {
    quoteNumber: "26-0042-Q1",
    isDraft: false,
    date: "2026-12-05T15:00:00Z",
    validUntil: "2027-01-04",
    customerName: "Surgery Center LLC",
    billingAddress: "PO Box 1, Cincinnati, OH 45202",
    siteLabel: "Surgery Center",
    siteAddress: "1 Main St, Cincinnati, OH",
    jobNumber: "26-0042",
    scope: "Replace the main panel.\nPull a permit.",
    notes: null,
    lines: [
      { description: "Labor", quantity: 1.5, rate: 9_500, amount: 14_250 },
      { description: "Breakers", quantity: 2, rate: 4_250, amount: 8_500 },
    ],
    subtotal: 22_750,
    preparedBy: "Olive Office",
  };

  it("renders the quote's numbers", () => {
    const file = latin1(renderQuotePdf(quote));
    expectValidStructure(file);
    expect(file).toContain("(26-0042-Q1)");
    expect(file).toContain("($142.50)");
    expect(file).toContain("($227.50)");
    expect(file).toContain("(1.5)");
  });

  it("flows long quotes onto more pages, with page numbers", () => {
    const lines = Array.from({ length: 80 }, (_, i) => ({
      description: `Line ${i + 1}: furnish and install 20A circuit with 12/2 MC to new receptacle location`,
      quantity: 1,
      rate: 10_000,
      amount: 10_000,
    }));
    const file = latin1(renderQuotePdf({ ...quote, lines, subtotal: 800_000 }));
    expectValidStructure(file);
    const pages = Number(file.match(/\/Count (\d+)/)![1]);
    expect(pages).toBeGreaterThan(1);
    expect(file).toContain(`(Page ${pages} of ${pages})`);
  });

  it("marks drafts", () => {
    expect(latin1(renderQuotePdf({ ...quote, isDraft: true }))).toContain("(DRAFT QUOTE)");
  });
});
