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
