# Quickstart: Sobie v1

**Status**: Phase 1 output. Validation guide for local setup and for proving each user story works end-to-end. Assumes Phase 1 "Setup" tasks (T001–T005 in `tasks.md`) are done — these commands describe the app once that scaffolding exists, not today's empty repo.

## Prerequisites

- Node LTS, npm
- Docker, for `npx supabase start` (the Supabase CLI itself is an `npm install`-ed devDependency, invoked via `npx`, not a global/standalone install)
- A Google OAuth client (test credentials) for sign-in: set `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` before `npx supabase start` — see `research.md` §5 and `supabase/config.jsonc`
- The owner's anonymised answer-key fixture at `tests/answer-key/2026-09.json` (generated once, locally, per `plan.md`'s Answer Key section — never the real spreadsheet)

## Setup

```bash
npm install
cp .env.example .env.local        # fill NEXT_PUBLIC_SUPABASE_URL / PUBLISHABLE_KEY from `npx supabase start` output
npx supabase start                # local Postgres + Auth + Storage
npx supabase db reset             # applies supabase/migrations and supabase/seed.sql
npm run dev                       # http://localhost:3000
```

## Running the tests

```bash
npm run test           # Vitest: tests/engine, tests/answer-key, tests/db
npm run test:e2e       # Playwright: tests/e2e at 390px and 1280px (spec SC-004)
```

CI (`tasks.md` T004) runs lint, type-check, both test commands above, on every pull request.

## Validation scenarios

Each scenario proves one user story from `spec.md` is independently testable, per that story's "Independent Test". Engine-level scenarios reference `contracts/engine-api.md`; UI-level scenarios reference `contracts/server-actions.md`. None of these duplicate the full spec acceptance tables — see `spec.md` Requirements for the complete rule list.

### US1 — Accounts, envelopes and the ledger

1. `npm run test -- tests/answer-key` → every account and envelope month-end balance matches `tests/answer-key/2026-09.json` to the centavo (SC-001).
2. In the running app: create a bank, an account in it, and a fund envelope; record a transaction into that envelope/account; confirm Money → Funds shows the envelope's total as the sum of its accounts, converted to PHP (EN-1), and Money → Accounts shows the matching account total (EN-5).

### US2 — Spend from spendable envelopes

1. Seed two spendable envelopes with known balances and a 3-day-remaining period; open Spend and confirm the per-day figure equals `(sum of spendable balances) / days left` (SP-1).
2. Log a spend from one envelope/account pair; confirm both the envelope tile and the account's Money total drop by the same amount, and the toast offers Undo; click Undo and confirm both revert (SP-5, IV).
3. Trigger a rollover at a period boundary; cancel at the confirm screen and verify no balance changed; redo and confirm, and verify every row in the preview (`previewRollover`) matches what was actually written (SP-3, SP-4).

### US3 — Payroll budget

1. Create a payroll with income and budget items summing to less than income; call `moveToActual`; confirm the leftover (income − items) lands in the chosen spendable envelope and the transfer checklist lists one row per funding account (PB-2, PB-3).
2. After move-to-actual, attempt to edit a budget item's amount via the UI; confirm it is refused (PB-4) and that a direct `upsertBudgetItem` server-action call against that payroll also returns `ok: false`.

### US4 — Credit cards

1. Add a card with an 18th cut-off; add a charge on the 20th of a month; confirm it's attributed to next month's 18th statement (CC-1), and repeat with a card cut-off of 31 in a 30-day month to confirm the clamp to month-end (CC-1 edge case).
2. Add a 6-installment charge; confirm six occurrences appear, one per monthly cut-off, each for amount ÷ 6 (CC-2).
3. Leave one occurrence unallocated on an otherwise-ready statement; confirm `markStatementPaid`/the UI's "Mark as paid" is blocked with "Allocate first" (CC-8); allocate it, then confirm paying succeeds and For CC Payment drops by the allocated total, with Undo restoring it (CC-9).

### US5 — Account

1. Sign in with a fresh test Google account; confirm the setup guide appears with an empty household (AC-1).
2. Export everything; confirm the CSV's row count equals the household's transaction count (AC-3).
3. Delete the account, then sign in again before 30 days pass; confirm all data is restored; (do not test the >30-day purge path live — assert it instead via a `tests/db` test that fast-forwards `deleted_at`) (AC-5).

## Where to look next

- Full rule list and acceptance checks: `spec.md` Requirements.
- Mutation/API shapes used above: `contracts/server-actions.md`, `contracts/engine-api.md`, `contracts/export-api.md`.
- Table shapes, validation rules, state transitions: `data-model.md`.
- Why each technical choice was made: `research.md`.
