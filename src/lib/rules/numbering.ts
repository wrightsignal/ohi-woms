/**
 * Display formats for auto-numbered records. The next sequence number itself is
 * handed out by the database (one counter per year) so two people can never get
 * the same number. These functions only format it.
 */

const twoDigitYear = (year: number) => String(year % 100).padStart(2, "0");

/** Service calls: 2026, 1 -> "26-0001". Restarts at 0001 each year. */
export function formatServiceCallNumber(year: number, sequence: number): string {
  return `${twoDigitYear(year)}-${String(sequence).padStart(4, "0")}`;
}

/** Commercial projects: 2026, 1 -> "26-P-001". (Format to be confirmed with Zach.) */
export function formatProjectNumber(year: number, sequence: number): string {
  return `${twoDigitYear(year)}-P-${String(sequence).padStart(3, "0")}`;
}

/** Change orders, numbered per project: 1 -> "CO-001". */
export function formatChangeOrderNumber(sequence: number): string {
  return `CO-${String(sequence).padStart(3, "0")}`;
}
