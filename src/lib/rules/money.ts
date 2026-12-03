/**
 * Money is stored and calculated as integer cents, never floating-point dollars,
 * so totals always match QuickBooks to the penny.
 */
export type Cents = number;

/** "1,234.50", "$1234.5", 1234.5 -> 123450. Returns null for blank or invalid input. */
export function toCents(input: string | number | null | undefined): Cents | null {
  if (input === null || input === undefined) return null;
  const text = String(input).replace(/[$,\s]/g, "");
  if (text === "" || !/^-?\d*\.?\d*$/.test(text) || text === "." || text === "-") return null;
  const value = Number(text);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100);
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** 123450 -> "$1,234.50"; -50 -> "-$0.50" */
export function formatMoney(cents: Cents): string {
  return usd.format(cents / 100);
}

/** Line amount = quantity x rate, rounded to the cent (quantity may be fractional, e.g. 1.5 hours). */
export function lineAmount(quantity: number, rate: Cents): Cents {
  // toFixed guards against binary float noise like 1.5 * 3333 = 4999.499999...
  return Math.round(Number((quantity * rate).toFixed(6)));
}

export function sumCents(values: Cents[]): Cents {
  return values.reduce((total, v) => total + v, 0);
}
