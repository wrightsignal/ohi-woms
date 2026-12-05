/**
 * OHI's details as printed on quotes (and later, system-emailed invoices).
 *
 * OPEN ITEM (planning/DEVELOPMENT_PLAN.md): Zach to confirm the address, phone,
 * license number and quote terms. Blank (null) fields are left off the PDF.
 */
export const COMPANY = {
  name: "OHI Electric",
  addressLines: ["Cincinnati, OH"] as string[],
  phone: null as string | null,
  email: null as string | null,
  website: null as string | null,
  license: null as string | null,
  /** Printed at the bottom of every quote. */
  quoteTerms: [
    "Pricing is based on the scope above. Work outside this scope will be quoted separately.",
    "Sales tax, where it applies, is added at invoicing.",
    "Payment is due per the terms on the invoice.",
  ],
  /** Days a quote stays good when no "valid until" date is set. */
  quoteValidDays: 30,
};
