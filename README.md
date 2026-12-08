# OHI Electric — Work Order Management

Leads, service calls, commercial projects, daily logs and QuickBooks Online invoicing for OHI Electric.

- Requirements: OHI's requirements document (`planning/OHI_Work_Order_System_Requirements.docx`) is a client document kept out of the repo; ask for a copy.
- Development plan and decisions: [planning/DEVELOPMENT_PLAN.md](planning/DEVELOPMENT_PLAN.md)

**Stack:** Next.js 16 (App Router, Cache Components) · Supabase (Postgres, Auth, Storage, RLS) · Tailwind + shadcn/ui · Vercel

## Local setup

Needs Node 24+ and Docker Desktop (running).

```powershell
npm install
npm run db:start            # starts local Supabase in Docker, applies migrations
npx supabase status         # copy the API URL, publishable key and secret key
copy .env.example .env.local   # then paste those values in
npm run create-admin -- "Your Name" you@example.com
npm run dev
```

Open http://localhost:3000 and sign in with that email. Local emails (sign-in codes, @mention notices) don't really send: read them in Mailpit at http://127.0.0.1:54324.

## QuickBooks sandbox (local)

1. On developer.intuit.com, open your app → **Keys & credentials** (Development) and add the redirect URI `http://localhost:3000/api/qbo/callback`.
2. In `.env.local`, set `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_ENVIRONMENT=sandbox`, and `QBO_TOKEN_KEY`. Make the key with:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```
3. `npm run dev`, sign in as an admin, open **QuickBooks** in the menu, click **Connect QuickBooks**, and pick your sandbox company.
4. Back on that page, **Test connection** reads the company name from QuickBooks, renewing the access token first if it's about to expire.

How it works: `/api/qbo/connect` sends the admin to Intuit with a random `state` (kept in a short-lived httpOnly cookie). `/api/qbo/callback` checks the state, trades the code for tokens, and saves them **encrypted** (AES-256-GCM) in `qbo_connection`. `withQbo()` in `src/lib/qbo/connection.ts` refreshes the access token 5 minutes before it expires, retries once on a 401, and always stores the newest refresh token. If QuickBooks refuses the tokens (`invalid_grant`), the page asks an admin to reconnect.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | App at http://localhost:3000 |
| `npm test` | Unit tests for business rules (Vitest) |
| `npm run db:test` | Database access-rule tests (pgTAP). Needs the local DB running |
| `npm run typecheck` / `npm run lint` | TypeScript / ESLint |
| `npm run db:reset` | Rebuild the local DB from migrations + seed |
| `npm run db:types` | Regenerate `src/lib/database.generated.ts` from the local DB |
| `npm run create-admin -- "Name" email` | Create an admin (first-time setup only) |

## How it's put together

- **Sign-in:** email a 6-digit code (also a link). No passwords. Sign-up is off: admins add people on the Users page.
- **Access levels:** Admin, Office, Field. Enforced in the database with row-level security, not just hidden in the UI. Financial data lives in separate tables that Field users can't read at all.
- **Money** is integer cents everywhere (`src/lib/rules/money.ts`).
- **Business rules** (change-order totals, % complete, over/under billing, invoicing status) are plain tested functions in `src/lib/rules/`.
- **Migrations** in `supabase/migrations/`, access-rule tests in `supabase/tests/`.
- **Field uploads:** daily logs and photos go into an on-phone queue (`src/lib/upload-queue/`) and upload when there's signal. Ids are made on the phone so retries never duplicate.
- **Email:** `src/lib/email.ts` sends via Resend in production (`RESEND_API_KEY`, `EMAIL_FROM`) and to Mailpit locally (`MAILPIT_URL`). Supports PDF attachments.
- **Quotes** (`quotes`, `quote_lines`, `quote_sends`) are office-only tables; field users have no access. Quotes are saved through the `save_quote` / `revise_quote` database functions so a quote and its lines always save together. PDFs come from a small built-in writer in `src/lib/pdf/` (no PDF library). OHI's details on the PDF are in `src/lib/company.ts`.
- **Projects** (`projects`, `project_crew`, `project_contacts`, `stages`, `inspections`): numbered `YY-P-NNN` by a trigger, which also creates the 6 fixed stages. Field users see only projects where they're the foreman or on the crew (`private.can_access_project`), and can't change stage dates. Daily logs and attachments belong to either a service call or a project (`src/lib/log-target.ts`); project files are stored under `projects/<id>/` in `job-files`.
- **Project money** (`change_orders` with their `change_order_lines` and `change_order_sends`, `project_financials`, `stage_budgets`, and the `change-order-files` bucket) is office-only, with no field policies. Field users get only the budget-weighted % complete, through the `project_percent_complete()` database function (`src/lib/project-percent.ts`).
