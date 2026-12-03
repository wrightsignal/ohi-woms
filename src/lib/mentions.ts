/**
 * @mentions in daily logs are written as "@Full Name" (the composer inserts the
 * full name when you pick someone). These helpers find and highlight them.
 */

type Person = { id: string; name: string };

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function mentionPattern(name: string): RegExp {
  // "@Bruce Tech" but not "@Bruce Techs"; case-insensitive.
  return new RegExp(`@${escapeRegExp(name)}(?![\\p{L}\\p{N}_])`, "iu");
}

/** Ids of everyone tagged in the text. */
export function findMentions(body: string, people: Person[]): string[] {
  return people.filter((p) => p.name.trim() && mentionPattern(p.name).test(body)).map((p) => p.id);
}

export type Segment = { text: string; mention: boolean };

/** Splits text into plain and @mention pieces, for bold rendering. Longest names win. */
export function splitMentions(body: string, names: string[]): Segment[] {
  const sorted = [...new Set(names.filter((n) => n.trim()))].sort((a, b) => b.length - a.length);
  if (sorted.length === 0) return [{ text: body, mention: false }];

  const pattern = new RegExp(`(@(?:${sorted.map(escapeRegExp).join("|")}))(?![\\p{L}\\p{N}_])`, "giu");
  const segments: Segment[] = [];
  let last = 0;
  for (const match of body.matchAll(pattern)) {
    const start = match.index;
    if (start > last) segments.push({ text: body.slice(last, start), mention: false });
    segments.push({ text: match[0], mention: true });
    last = start + match[0].length;
  }
  if (last < body.length) segments.push({ text: body.slice(last), mention: false });
  return segments;
}

/** The "@partial" being typed right before the cursor, if any. */
export function mentionQueryAt(text: string, cursor: number): { query: string; start: number } | null {
  const before = text.slice(0, cursor);
  const match = /(^|\s)@([\p{L}\p{N}_'-]*(?: [\p{L}\p{N}_'-]*)?)$/u.exec(before);
  if (!match) return null;
  return { query: match[2], start: cursor - match[2].length - 1 };
}
