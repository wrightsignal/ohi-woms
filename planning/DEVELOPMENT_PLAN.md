# OHI Electric — Work Order Management System: Development Plan

## Status (updated 2026-12-07)
- **Phase 0 — Foundation:** done. Sign-in by emailed 6-digit code (also a link), Users admin, role-based shell, RLS + pgTAP tests, CI.
- **Phase 1 — Service calls in the field:** done, piloted on Vercel/Supabase.
  Customers/sites/contacts, opportunities + convert, service call page (on-site contact, status, Quote Needed, flag, visits),
  Jobs dashboard (views in the URL, filters, columns, saved/shared views, Excel export), daily logs with photos and
  @mention emails, offline upload queue, Files, My Jobs (field) and Today board (office).
- **Decided while building Phase 1:**
  - The dashboard's Outstanding column arrives with QuickBooks in Phase 2 (there's no balance data before then).
  - Until Phase 2, Invoicing Status is set by hand, except Complete → Ready to Invoice, which is automatic.
  - Techs can flag jobs and can only move a quote from No Quote to Quote Needed; reassigning, customer/site and billing are office-only (enforced in the database).
  - Photos shrink to 2000 px JPEG on the phone before upload. Logs and photos wait on the phone (IndexedDB) until there's signal.
  - Email: Resend in production (needs the OHI sending domain); local development uses Supabase's Mailpit inbox.
- **Phase 2 — Quotes & QBO invoicing:** split into slices because there's no QBO sandbox yet.
  - **2a Quotes** (built, needs local verification; see below): quote builder on a service call, PDF, optional email, approve/decline, revise.
  - **2b QBO connect:** the OAuth connection is built (Admin › QuickBooks: connect, test, reconnect, disconnect; tokens encrypted in `qbo_connection`; auto-refresh). Scopes are accounting + openid email; no Payments scope. Still to do: link/create QBO Customers.
  - **2c Invoices** (needs sandbox): invoice builder prefilled from the approved quote, push to QBO, send via QBO or PDF email.
  - **2d Payments** (needs sandbox): webhooks + nightly CDC, balances, Outstanding (staff-only view), automatic Invoicing Status.
- **Decided while building 2a:**
  - **Quote lines are free text** (description, qty, rate). No item catalog and no lookups. This replaces "quote lines pick from QBO items". For 2c: QBO needs an ItemRef on each invoice line, so every line maps to one default QBO service item (chosen once in admin settings) with the line's own description. Taxability gets decided then.
  - Emailing a quote is optional. A quote can be marked sent (handed over some other way) or approved/declined straight from draft.
  - Only drafts can be edited. **Revise** copies a sent, approved or declined quote into a new draft (next Q number) and marks the original Revised. A job can have several approved quotes (e.g. main scope plus add-ons); the job's Quotes card shows the approved total, which is what invoices get measured against (decided 2026-12-08, replacing "one approved quote per job"). Drafts and approved quotes can be deleted; sent, declined and revised ones are kept.
  - The job's Quote column follows its quotes automatically: any approved → Quote Approved; any draft/sent → Quote in Draft; only declined → No Quote; all deleted → Quote Needed.
  - Quote PDFs are generated on demand by a small built-in PDF writer (`src/lib/pdf/`), with no PDF library and nothing stored. Sent quotes can't change, so re-rendering gives the same document.
  - Rates may be negative, for discount lines.
  - Webhook/cron writes in 2b–2d have no user session, so they'll need a narrow, documented exception to the "admin client only for Auth" rule: `src/lib/qbo/` only, behind Next route handlers + Vercel Cron with `CRON_SECRET`.
- **Phase 3 — Commercial projects:** started 2026-12-07, ahead of finishing QBO (2b–2d resume once the Intuit app is set up). Split into slices:
  - **3a Projects** (built, needs Zach's click-through): projects list, project page (Project Info, Stages, Inspections, Daily Logs, Files), 6 stages created automatically, inspections, logs/photos/files on projects, Opportunity → Project convert, "My projects" on the field home, "Late stages" card on the Today board.
  - **3b Change Orders + Finance** (built, staff only): CO list with summary boxes, a quote-style CO builder with PDF and optional email, a signed-copy file per CO, contract/billed/AR numbers, stage budgets and actuals, Costs table, Over/Under Billed, budget-weighted %, Open AR in the project header.
  - **3c Calendar:** projects, visits and inspections on one week/month calendar.
- **Decided while building 3a:**
  - Project numbers are `YY-P-NNN` (26-P-001), resetting each year (confirmed by Zach).
  - Field access to a project = its **foreman + a crew list** picked by the office. Crew see and update it like the foreman. **Any active user** can be picked as foreman, PM or crew, whatever their position or access level (Zach, 2026-12-09).
  - GC contacts on a project are **picked from the GC's existing contacts** (add new ones on the GC's customer page).
  - Project status: Upcoming / Active / On Hold / Complete. New projects start Active if the start date is today or earlier, otherwise Upcoming; after that the office sets it.
  - Every new project starts with the usual 6 stages (Temp Power and Lighting, Rough In, Above Ceiling, Finish, Final Inspection, Punch). **The office can rename them** (in Stages or in Finance → Edit costs), **add more** (added after the last) and **remove** ones a project doesn't need (Zach, 2026-12-09). Removing a stage drops its budget; inspections tied to it stay, unlinked.
  - Field users can change a stage's status, % and notes, but **not its dates** (enforced in the database). Complete sets 100%, Not Started clears %.
  - % complete uses equal stage weights until stage budgets arrive in 3b.
  - Daily logs and attachments belong to exactly one service call **or** one project. Project files live under `projects/<id>/` in the same `job-files` bucket.
- **Decided while building 3b:**
  - Contract, billed to date and Open AR are typed in by the office (commercial billing to QBO stays out of v1). Blank counts as $0.
  - Change orders are numbered CO-001 per project. Each CO can carry one file (the signed CO), kept in a staff-only `change-order-files` bucket. Staff can delete any CO.
  - **Change orders are built like quotes** (Zach): description, GC CO #, respond-by date, scope, free-text lines (qty × rate, negative rate for a deduct), notes. The CO amount is the total of its lines. It has a PDF and can optionally be emailed to the GC's contacts (project contacts listed first); emailing a draft marks it Sent. Approve / Reject work from Draft or Sent. Approved or rejected COs are locked; **"Back to draft"** reopens one for edits (no Revise copies, unlike quotes). Our cost and the signed copy stay office-only and never print.
  - The Costs table's CO row: budget = sum of approved CO amounts; actual = one office-entered "actual cost on approved COs" number per project.
  - % complete is budget-weighted once budgets are entered. It's computed in the database (`project_percent_complete`), so field users see the same % without being able to read any budget.
  - Over/Under Billed = Billed to Date − (% complete × Revised Contract): shown as "Over billed" (green) or "Under billed" (red).

## Context
OHI Electric (commercial electrical subcontractor, Cincinnati/NKY) runs leads, service calls and GC projects out of an Excel tracker. Zach Bourgraf (owner) wrote `planning/OHI_Work_Order_System_Requirements.docx` asking for a no-frills system: opportunities → service calls or commercial projects, phone-first field updates, and QuickBooks invoicing for service calls. The repo is empty (no commits yet), so this is a greenfield build. This plan combines the requirements doc with the decisions made in the planning Q&A, which resolved several gaps and contradictions in the doc.

## Decisions log (from planning Q&A)
| Topic | Decision |
|---|---|
| QuickBooks | **QuickBooks Online** (REST API + OAuth2 + webhooks) |
| Connectivity | Online app; photos and daily logs **queue on the phone** and upload when signal returns (not full offline) |
| Login | **Email magic link / code** (no passwords) |
| Scale | **Under 15 users** |
| Visits | Service call has **many scheduled visits** (tech, date, start and end time). Visits column = count. Scheduled Date = next upcoming visit |
| Crew | **Lead tech + helpers** per visit. Lead shows on the dashboard; helpers see the job and their calendar |
| Quotes | **In-app line-item quote builder** → PDF → email, with recipient picker (customer contacts + OHI office users + free entry). Quote lines carry into the invoice |
| Field + money | Field users see **no financials at all** |
| Customers | **Customer → many Sites** (Customer links to a QBO Customer) |
| Invoice delivery | **Per invoice:** send via QBO (online pay) *or* email a PDF from the system. Payments always flow back from QBO |
| Invoice numbers | **QBO's sequence** (QBO assigns DocNumber) |
| Sales tax | **QBO handles it** (item taxability + QBO tax settings) |
| % complete | **Budget-weighted stages**: Not Started 0, Complete 100, In Progress = **PM-entered %** |
| Change orders | **Project-level, not per stage.** Costs table gets a separate "Approved Change Orders" row; per-stage CO column dropped |
| Finance v1 | **Summary boxes + Costs table only** (no Invoices or Labor Report sub-tabs) |
| Commercial → QBO | **Phase 2** (after v1) |
| @mention notify | **Email** |
| Migration | **Start fresh**: office enters active work at go-live |
| Stack | **Next.js (TypeScript) + Supabase + Vercel**, installable PWA |
| Ownership | Undecided, so keep it boring, managed and documented |
| Timeline | **ASAP, phased** releases |
| Flag | **Manual toggle** (optional reason) |
| Field permissions | Field can edit **everything non-financial** on assigned work: completion status, Quote Needed, stage status/%, inspections, logs, photos |
| Invoicing status | **Mostly automatic** (see rules below) |
| Calendar sync | **In-app only** for v1 |
| Home page | **Role-based**: Admin/Office "Today" board; Field "My Jobs" |

## Architecture
- **App:** Next.js (App Router, TypeScript, Server Actions), Tailwind + shadcn/ui. Mobile-first layouts for Field screens; dense table layouts for Office.
- **Backend:** Supabase: Postgres, Auth (magic link / OTP via custom SMTP), Storage (photos/docs), Row-Level Security. Hosted on Vercel. Separate **staging** and **production** Supabase projects.
- **Email:** Resend or Postmark, sending from an OHI domain (SPF/DKIM). Used for magic links, @mentions, quote PDFs and system-sent invoice PDFs.
- **PDF:** `@react-pdf/renderer` for quotes. Invoice PDFs are fetched from QBO (`GET /invoice/{id}/pdf`) so the paper copy always matches the books.
- **Tables:** TanStack Table (filters, sort, column show/hide, saved views); `exceljs` for Excel export.
- **Calendar:** FullCalendar (week/month, resource filter by tech).
- **PWA:** manifest + service worker; IndexedDB **upload queue** with retry for photos and logs; client-side image compression; `tel:` and `mailto:` links.
- **Background jobs:** Vercel Cron + Supabase Edge Functions for QBO webhook handling, token refresh and a nightly reconciliation sync.

### Security model (RLS)
- Roles: `admin`, `office`, `field` on `users`. Inactive users can't log in, but their history is kept.
- **Financial data lives in separate tables** (`quotes`, `invoices`, `change_orders`, `project_financials`, `stage_budgets`) so Field gets no row access to them at all. No column-level hacks.
- Field can read and write only service calls where they're lead or helper on a visit, and projects where they're foreman (or assigned crew).

## Data model (core tables)
- `users` (name, position: Owner/Office/Foreman/Technician, role, phone, email, active)
- `customers` (name, billing info, `qbo_customer_id`) → `sites` (address, notes) → `contacts` (name, phone, email, role)
- `opportunities` (customer/GC, contact, site/address, description, est. value, lead source, received date, status: New/Quoted/Approved/Lost, `converted_to`)
- `service_calls` (job_no `YY-NNNN`, customer, site, on-site contact name/phone/email, issue description, lead tech, completion status, quote status, invoicing status, flag + reason)
- `visits` (service_call, start/end datetime, lead tech) + `visit_assignees` (helpers)
- `quotes` / `quote_lines` (item ref, description, qty, rate, amount); `quote_sends` (recipients, timestamp)
- `invoices` / `invoice_lines` (`qbo_invoice_id`, doc_number, date, due date, memo, total, balance, sync status, is_final)
- `projects` (project_no, name, status, sq ft, job type, address, GC customer, foreman, PM, permit obtained, start/end) + `project_contacts` (GC contacts)
- `project_financials` (original contract, open AR, billed to date): office-entered
- `stages` (6 fixed rows per project: start/finish dates, status Not Started/In Progress/Complete/Blocked, pct_complete, notes) + `stage_budgets` (starting budget, actual cost)
- `co_costs` (one row per project: actual cost against approved COs, for the Costs table CO row)
- `inspections` (project, name/type, stage, datetime, result Scheduled/Passed/Failed, notes)
- `change_orders` (CO-NNN per project, due date, description, amount, cost, status Draft/Sent/Approved/Rejected, GC CO #, attachment)
- `daily_logs` (polymorphic: service_call_id XOR project_id, author, date, body) + `mentions`
- `attachments` (owner type/id, storage path, kind photo/doc, uploaded_by)
- `qbo_connection` (encrypted tokens, realm id), `qbo_items` cache, `qbo_sync_log`
- `saved_views` (user or shared, table, filters/columns/sort JSON), `audit_log`, `counters` (per-year job numbers)

### Key business rules
- **Job numbers:** service calls `YY-NNNN`, resetting each year (26-0001). Projects default to `YY-P-NNN` (confirm with Zach). COs `CO-001` per project.
- **Invoicing status:** Not Invoiced → *Ready to Invoice* (manual, or auto when the tech marks Complete) → *Partially Invoiced* (sum of invoices < approved quote total, and no invoice marked final) → *Fully Invoiced* (sum ≥ approved quote, or an invoice marked "final" when there's no quote).
- **Outstanding** = sum of QBO invoice balances (updated by webhooks).
- **Change order summary:** Original Contract; Approved = sum of approved; Pending = Draft + Sent; Revised = Original + Approved; Overdue = count with due date < today and status Draft/Sent. Rejected COs stay listed but drop out of all totals.
- **Costs table:** 6 stage rows (Starting Budget = Updated Budget, Actual, % Used) + "Approved Change Orders" row (budget = approved CO amounts, actual = `co_costs`) + Total.
- **% complete** = Σ(stage budget × stage %) ÷ Σ(stage budgets) (falls back to equal weight if no budgets). **Over/Under Billed** = Billed to Date − (% complete × Revised Contract).
- **Red stage:** finish date < today and status ≠ Complete. Red-flag style is also reused on the Today board.

## QuickBooks Online integration (Phase 2 of build)
1. Intuit developer app; OAuth2 connect screen (Admin only); tokens encrypted at rest; proactive refresh (access token 1 h, refresh token 100 days rolling). Admin is alerted by email if the connection breaks.
2. **Items:** pull QBO Products/Services into `qbo_items` (nightly + on demand). Quote and invoice lines pick from this list, so taxability comes along with the item.
3. **Customers:** link an existing QBO Customer (search) or create one on first invoice.
4. **Invoice push:** create the Invoice without DocNumber (QBO assigns it) and store the id, DocNumber, totals and tax back. Delivery choice per invoice: `POST /invoice/{id}/send` (QBO email, online pay) *or* fetch the QBO PDF and email it via Resend to the chosen recipients.
5. **Payments back:** QBO webhooks (Invoice and Payment entities) → re-fetch the invoice → update balance → recompute Outstanding and Invoicing Status. A nightly Change Data Capture reconciliation catches missed webhooks.
6. Edits made in QBO win. The app shows invoices read-only after push (editing an invoice after push = edit it in QBO). This avoids two-way conflict logic.
7. Develop against a **QBO sandbox company**. Production connect happens at Phase 2 go-live with OHI's QBO admin present.

## Build phases (ship in slices)
**Phase 0 — Foundation (~1 wk):** repo, Next.js/Supabase/Vercel, staging + prod, CI (typecheck, lint, tests), magic-link auth via custom SMTP, users admin (Admin only), role-based nav shell, RLS skeleton plus RLS tests.

**Phase 1 — Service calls in the field (~4 wks) → GO-LIVE #1**
- Customers / Sites / Contacts
- Opportunities list + statuses + **Convert** (→ service call now; → project in Phase 3)
- Service call create/edit; dispatch = add visit (lead + helpers, date/time); manual flag
- **Jobs dashboard** with the doc's columns (minus Procurement/Review), color badges, filters on every status, column show/hide, sort, saved views (personal + shared), Excel export. Money columns are placeholders until Phase 2.
- **Field phone experience:** My Jobs (today/upcoming), job detail with on-site contact at the top (tap to call/email), status updates, Quote Needed, daily log with photos/docs, @mention → email, upload queue
- Files tab per job; role-based home (Today board / My Jobs)

**Phase 2 — Quotes & QBO invoicing (~3 wks) → GO-LIVE #2**
- Quote builder (QBO items, description, qty × rate, totals) → branded PDF → email with recipient picker; quote status automation
- QBO connect, items/customer sync, invoice builder (QB-like, 2–6 lines, prefilled from the approved quote), push, send-via-QBO or PDF email, webhooks, Outstanding + Invoicing Status automation

**Phase 3 — Commercial projects + calendar (~4 wks) → GO-LIVE #3**
- Project page: header (number, name, status, sq ft/type, address, % bar, AR, dates) + left menu: Project Info, Stages, Inspections, Daily Logs, Change Orders, Finance, Files
- Stages with PM % and red-overdue; Inspections list; Change Orders tab (summary boxes, list, PDF upload); Finance (summary boxes + Costs table)
- Opportunity → Project convert
- **Unified calendar:** projects as multi-day all-day bars; visits as timed blocks; scheduled inspections; week/month; tech filter

**Phase 4 — Hardening (~1 wk):** audit log, backups/PITR check, error monitoring (Sentry), admin runbook (QBO reconnect, add/deactivate user), short user guides (office + field one-pagers).

**Backlog (post-v1, explicitly out):** commercial billing to QBO, Finance Invoices/Labor Report sub-tabs, ICS calendar feed, SMS/push notifications, Excel import, auto-flag rules, QBO Estimates sync, plus everything in the doc's "Leave out" list (RFIs, submittals, purchasing, pay apps, forecasting, inventory, committed costs, margin reports, tags, departments).

## Open items (defaults assumed; confirm with Zach)
- Default visit length (default 2 h) and invoice terms (default: the QBO customer's terms, else Net 30)
- Sending email domain + DNS access for SPF/DKIM
- Quote PDF branding: logo, address, phone, license #, terms/fine print. Placeholders live in `src/lib/company.ts`; blank fields are left off the PDF.
- The job's Quote column has no "Quote Sent" value, so a sent quote shows as "Quote in Draft" on the dashboard. Add a `quote_sent` value?
- Who is the QBO admin for the OAuth connect, and does OHI use QBO automated sales tax?
- Should a Foreman also be able to see helpers' service calls, or only their projects?

## Verification
- **Unit (Vitest):** CO summaries (rejected excluded), revised contract, budget-weighted % complete, over/under billed, invoice/quote totals, invoicing-status transitions, year-reset job numbering.
- **RLS tests:** a Field user cannot select from `quotes`, `invoices`, `change_orders`, `project_financials`, `stage_budgets`, and only sees assigned jobs.
- **E2E (Playwright), desktop + mobile viewport:** opportunity → convert → dispatch visit → tech logs on phone with photo + @mention (email captured via a test inbox) → mark complete → quote → invoice → push to the QBO sandbox → simulated payment webhook → Outstanding = 0, status Fully Invoiced.
- **Upload queue:** go offline in DevTools, add a log + photos, come back online, verify upload.
- **Pilot per go-live:** Zach + office + 2 techs on staging for a week before each production cut-over.
