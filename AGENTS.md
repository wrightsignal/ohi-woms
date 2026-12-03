<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## OHI work order system: project rules

- Plan and decisions: `planning/DEVELOPMENT_PLAN.md`. Requirements: `planning/OHI_Work_Order_System_Requirements.docx` (git-ignored client document; may only exist locally). Don't build features the plan lists as out of scope.
- Money is integer cents (`src/lib/rules/money.ts`). Never store or add dollars as floats.
- Business rules go in `src/lib/rules/` as pure functions with Vitest tests next to them.
- Every new table: enable RLS, revoke from `anon`, write policies using `private.is_active_user()` / `private.is_staff()` / `private.is_admin()`, and add pgTAP tests in `supabase/tests/`.
- Financial data (quotes, invoices, change orders, budgets, contract amounts) goes in tables Field users have no policy on. Don't put dollar columns on job tables.
- Read the session through `src/lib/auth.ts` (`getCurrentUser`, `requireRole`) and re-check it in every Server Action. Use `src/lib/supabase/admin.ts` (secret key) only for Auth admin calls.
- Session reads must sit behind a `<Suspense>` boundary (Cache Components). The `(app)` layout already provides one.
