"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney, lineAmount, toCents } from "@/lib/rules/money";

/** One typed row in a quote or change order: free text, no item catalog. */
export type EditorLine = { description: string; quantity: string; rate: string };

type Row = EditorLine & { key: number };

/** A blank row with a key no other row has. */
const blankRow = (rows: Row[]): Row => ({
  key: rows.reduce((max, r) => Math.max(max, r.key), -1) + 1,
  description: "",
  quantity: "1",
  rate: "",
});

/** Live amount for a typed row, or null while it isn't a valid number yet. */
function rowAmount(row: EditorLine): number | null {
  const quantity = row.quantity.trim() === "" ? 1 : Number(row.quantity.replace(/,/g, ""));
  const rate = toCents(row.rate);
  if (!Number.isFinite(quantity) || rate === null) return null;
  return lineAmount(quantity, rate);
}

/**
 * Line items with a live total. Rows post as parallel line_description / line_quantity /
 * line_rate fields, read on the server by parseQuoteLines().
 */
export function LineItems({ initial, note }: { initial: EditorLine[]; note?: string }) {
  const [rows, setRows] = useState<Row[]>(() =>
    initial.length > 0 ? initial.map((l, i) => ({ ...l, key: i })) : [blankRow([])],
  );

  const update = (key: number, change: Partial<EditorLine>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const move = (index: number, by: number) =>
    setRows((rs) => {
      const next = [...rs];
      const [row] = next.splice(index, 1);
      next.splice(index + by, 0, row);
      return next;
    });
  const remove = (key: number) =>
    setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== key) : [blankRow(rs)]));

  const total = rows.reduce((sum, r) => sum + (rowAmount(r) ?? 0), 0);

  return (
    <div className="flex flex-col gap-2">
      <div className="hidden grid-cols-[1fr_5rem_7rem_6rem_5.5rem] gap-2 text-xs font-medium text-muted-foreground sm:grid">
        <span>Description</span>
        <span className="text-right">Qty</span>
        <span className="text-right">Rate</span>
        <span className="text-right">Amount</span>
        <span />
      </div>
      {rows.map((row, i) => {
        const amount = rowAmount(row);
        return (
          <div
            key={row.key}
            className="grid grid-cols-[1fr_1fr_1fr] gap-2 rounded-md border p-2 sm:grid-cols-[1fr_5rem_7rem_6rem_5.5rem] sm:items-center sm:border-0 sm:p-0"
          >
            <Input
              name="line_description"
              value={row.description}
              onChange={(e) => update(row.key, { description: e.target.value })}
              placeholder="Labor, material, trip charge…"
              aria-label={`Line ${i + 1} description`}
              className="col-span-3 sm:col-span-1"
              maxLength={500}
            />
            <Input
              name="line_quantity"
              value={row.quantity}
              onChange={(e) => update(row.key, { quantity: e.target.value })}
              inputMode="decimal"
              aria-label={`Line ${i + 1} quantity`}
              className="text-right"
            />
            <Input
              name="line_rate"
              value={row.rate}
              onChange={(e) => update(row.key, { rate: e.target.value })}
              inputMode="decimal"
              placeholder="0.00"
              aria-label={`Line ${i + 1} rate`}
              className="text-right"
            />
            <span className="self-center text-right text-sm tabular-nums">
              {amount === null ? "—" : formatMoney(amount)}
            </span>
            <div className="col-span-3 flex justify-end sm:col-span-1">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Move down"
                disabled={i === rows.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove line" onClick={() => remove(row.key)}>
                <Trash2 className="text-destructive" />
              </Button>
            </div>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <Button type="button" variant="outline" size="sm" onClick={() => setRows((rs) => [...rs, blankRow(rs)])}>
          <Plus /> Add line
        </Button>
        <p className="text-sm">
          Total <span className="ml-2 text-lg font-semibold tabular-nums">{formatMoney(total)}</span>
        </p>
      </div>
      {note && <p className="text-right text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

/** Lines saved in the database -> rows for the editor. */
export function toEditorLines(lines: { description: string; quantity: number | string; rate_cents: number }[]): EditorLine[] {
  return lines.map((l) => ({
    description: l.description,
    quantity: String(Number(l.quantity)),
    rate: (l.rate_cents / 100).toFixed(2),
  }));
}
