import type { AppRole, Database, UserPosition } from "@/lib/database.types";

export const POSITION_LABEL: Record<UserPosition, string> = {
  owner: "Owner",
  office: "Office",
  foreman: "Foreman",
  technician: "Technician",
};

export const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Admin",
  office: "Office",
  field: "Field",
};

export const ROLE_DESCRIPTION: Record<AppRole, string> = {
  admin: "Everything, including users and QuickBooks",
  office: "Opportunities, service calls, projects, change orders and money",
  field: "Assigned work only: logs, photos, status. No dollar amounts",
};

/** The access level a position usually gets. Admins can override it. */
export const DEFAULT_ROLE_FOR_POSITION: Record<UserPosition, AppRole> = {
  owner: "admin",
  office: "office",
  foreman: "field",
  technician: "field",
};

// Job statuses -------------------------------------------------------------------------

type Enums = Database["public"]["Enums"];
export type CompletionStatus = Enums["completion_status"];
export type QuoteStatus = Enums["quote_status"];
export type InvoicingStatus = Enums["invoicing_status"];
export type OpportunityStatus = Enums["opportunity_status"];
export type QuoteState = Enums["quote_state"];

/** Label + badge color. Colors follow the dashboard screenshot in the requirements doc. */
export type StatusStyle = { label: string; className: string };

const dark = "bg-zinc-800 text-white";
const blue = "bg-blue-700 text-white";
const amber = "bg-amber-400 text-amber-950";
const brown = "bg-amber-700 text-white";
const green = "bg-emerald-600 text-white";
const gray = "bg-zinc-400 text-white";
const red = "bg-red-600 text-white";

export const COMPLETION_STATUS: Record<CompletionStatus, StatusStyle> = {
  open: { label: "Open", className: dark },
  in_progress: { label: "In Progress", className: blue },
  on_hold: { label: "On Hold", className: amber },
  complete: { label: "Complete", className: green },
};

export const QUOTE_STATUS: Record<QuoteStatus, StatusStyle> = {
  no_quote: { label: "No Quote", className: dark },
  quote_needed: { label: "Quote Needed", className: amber },
  quote_in_draft: { label: "Quote in Draft", className: brown },
  quote_approved: { label: "Quote Approved", className: green },
};

export const INVOICING_STATUS: Record<InvoicingStatus, StatusStyle> = {
  not_invoiced: { label: "Not Invoiced", className: gray },
  ready_to_invoice: { label: "Ready to Invoice", className: amber },
  partially_invoiced: { label: "Partially Invoiced", className: blue },
  fully_invoiced: { label: "Fully Invoiced", className: green },
};

/** A single quote's own status (the job's Quote column is QUOTE_STATUS above). */
export const QUOTE_STATE: Record<QuoteState, StatusStyle> = {
  draft: { label: "Draft", className: brown },
  sent: { label: "Sent", className: blue },
  approved: { label: "Approved", className: green },
  rejected: { label: "Declined", className: red },
  revised: { label: "Revised", className: gray },
};

export const OPPORTUNITY_STATUS: Record<OpportunityStatus, StatusStyle> = {
  new: { label: "New", className: blue },
  quoted: { label: "Quoted", className: amber },
  approved: { label: "Approved", className: green },
  lost: { label: "Lost", className: red },
};

// Projects -------------------------------------------------------------------------------

export type ProjectStatus = Enums["project_status"];
export type StageStatus = Enums["stage_status"];
export type InspectionResult = Enums["inspection_result"];

export const PROJECT_STATUS: Record<ProjectStatus, StatusStyle> = {
  upcoming: { label: "Upcoming", className: dark },
  active: { label: "Active", className: blue },
  on_hold: { label: "On Hold", className: amber },
  complete: { label: "Complete", className: green },
};

export const STAGE_STATUS: Record<StageStatus, StatusStyle> = {
  not_started: { label: "Not Started", className: gray },
  in_progress: { label: "In Progress", className: blue },
  complete: { label: "Complete", className: green },
  blocked: { label: "Blocked", className: red },
};

export const INSPECTION_RESULT: Record<InspectionResult, StatusStyle> = {
  scheduled: { label: "Scheduled", className: blue },
  passed: { label: "Passed", className: green },
  failed: { label: "Failed", className: red },
};

export type ChangeOrderStatus = Enums["change_order_status"];

export const CHANGE_ORDER_STATUS: Record<ChangeOrderStatus, StatusStyle> = {
  draft: { label: "Draft", className: brown },
  sent: { label: "Sent", className: blue },
  approved: { label: "Approved", className: green },
  rejected: { label: "Rejected", className: red },
};

export const LEAD_SOURCES = [
  "Repeat customer",
  "Referral",
  "GC bid invite",
  "Phone call",
  "Website",
  "Email",
] as const;
