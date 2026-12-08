/**
 * A tiny PDF writer: text in Helvetica / Helvetica-Bold, lines and filled boxes on
 * US Letter pages. Enough for a quote, with no dependencies and no fonts to ship
 * (Helvetica is one of the 14 fonts every PDF reader has built in).
 *
 * Coordinates are in points (1/72 in) from the TOP-left corner, like a web page.
 */

export const PAGE_WIDTH = 612; // 8.5 in
export const PAGE_HEIGHT = 792; // 11 in

export type FontStyle = { size?: number; bold?: boolean; gray?: number };

// Character widths (per 1000 units of font size) for ASCII 32..126, from the
// standard Helvetica AFM metrics.
// prettier-ignore
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
// prettier-ignore
const HELVETICA_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

// Characters people paste from Word or email, mapped to their WinAnsi byte.
const WIN_ANSI_EXTRAS: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93,
  "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99,
};

/** One character -> its WinAnsi byte, or "?" for characters Helvetica can't show. */
function toWinAnsi(ch: string): number {
  const code = ch.codePointAt(0) ?? 63;
  if (code >= 32 && code <= 126) return code;
  if (code >= 160 && code <= 255) return code; // Latin-1: é, ñ, °, ½ ...
  return WIN_ANSI_EXTRAS[ch] ?? 63;
}

/** Text -> a string whose char codes are WinAnsi bytes (tabs and newlines become spaces). */
export function encodeWinAnsi(text: string): string {
  let out = "";
  for (const ch of text.replace(/[\t\r\n]+/g, " ")) out += String.fromCharCode(toWinAnsi(ch));
  return out;
}

function charWidth(byte: number, bold: boolean): number {
  if (byte >= 32 && byte <= 126) return (bold ? HELVETICA_BOLD : HELVETICA)[byte - 32];
  return 556; // accented letters and symbols: close enough for layout
}

/** Width of a line of text in points. */
export function textWidth(text: string, size: number, bold = false): number {
  let units = 0;
  for (const ch of encodeWinAnsi(text)) units += charWidth(ch.charCodeAt(0), bold);
  return (units * size) / 1000;
}

/**
 * Breaks text into lines no wider than maxWidth. Keeps the writer's own line breaks;
 * a single word too long for a line is cut.
 */
export function wrapText(text: string, maxWidth: number, size: number, bold = false): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (textWidth(candidate, size, bold) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      // Cut words that are wider than a whole line.
      let rest = word;
      while (textWidth(rest, size, bold) > maxWidth) {
        let cut = rest.length - 1;
        while (cut > 1 && textWidth(rest.slice(0, cut), size, bold) > maxWidth) cut--;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

/** Escapes a WinAnsi string for a PDF literal string: ( ) and \ need a backslash. */
function pdfString(encoded: string): string {
  return `(${encoded.replace(/([\\()])/g, "\\$1")})`;
}

const num = (n: number) => (Math.round(n * 100) / 100).toString();

export class PdfDocument {
  private pages: string[][] = [];

  constructor() {
    this.addPage();
  }

  get pageCount(): number {
    return this.pages.length;
  }

  /** Starts a new page; later drawing goes on it. */
  addPage(): void {
    this.pages.push([]);
  }

  private get ops(): string[] {
    return this.pages[this.pages.length - 1];
  }

  /** Draws text with its top-left corner at (x, y). Pass `page` to draw on an earlier page. */
  text(x: number, y: number, text: string, style: FontStyle = {}, page?: number): void {
    const size = style.size ?? 10;
    const baseline = PAGE_HEIGHT - y - size * 0.8;
    const target = page === undefined ? this.ops : this.pages[page];
    target.push(
      `BT ${num(style.gray ?? 0)} g /${style.bold ? "F2" : "F1"} ${num(size)} Tf ${num(x)} ${num(baseline)} Td ${pdfString(encodeWinAnsi(text))} Tj ET`,
    );
  }

  /** Text whose right edge sits at x. */
  textRight(x: number, y: number, text: string, style: FontStyle = {}, page?: number): void {
    this.text(x - textWidth(text, style.size ?? 10, style.bold), y, text, style, page);
  }

  line(x1: number, y1: number, x2: number, y2: number, width = 0.5, gray = 0.75): void {
    this.ops.push(
      `${num(gray)} G ${num(width)} w ${num(x1)} ${num(PAGE_HEIGHT - y1)} m ${num(x2)} ${num(PAGE_HEIGHT - y2)} l S`,
    );
  }

  /** A filled box with its top-left corner at (x, y). */
  box(x: number, y: number, width: number, height: number, gray = 0.93): void {
    this.ops.push(`${num(gray)} g ${num(x)} ${num(PAGE_HEIGHT - y - height)} ${num(width)} ${num(height)} re f`);
  }

  /** The finished file. */
  toBytes(info: { title?: string; author?: string } = {}): Uint8Array {
    // Every character below is a single byte (WinAnsi or ASCII), so string length = byte length.
    const objects: string[] = [];
    const add = (body: string) => objects.push(body); // the new length is the object's number

    const catalog = add(""); // filled in below, once the page tree's number is known
    const pagesId = add("");
    const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    const fontBold = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

    const pageIds: number[] = [];
    for (const ops of this.pages) {
      const content = ops.join("\n");
      const contentId = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
      pageIds.push(
        add(
          `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
            `/Resources << /Font << /F1 ${font} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${contentId} 0 R >>`,
        ),
      );
    }

    objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

    const infoParts = [
      info.title && `/Title ${pdfString(encodeWinAnsi(info.title))}`,
      info.author && `/Author ${pdfString(encodeWinAnsi(info.author))}`,
      "/Producer (OHI Work Orders)",
    ].filter(Boolean);
    const infoId = add(`<< ${infoParts.join(" ")} >>`);

    let out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
    const offsets: number[] = [];
    objects.forEach((body, i) => {
      offsets.push(out.length);
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });

    const xrefAt = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets) out += `${String(offset).padStart(10, "0")} 00000 n \n`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;

    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return bytes;
  }
}
