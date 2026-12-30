# Implementation Plan: Sobie v1

**Branch**: `001-sobie-v1` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

**Status**: Draft for owner approval, Phase 0/1 complete (`research.md`, `data-model.md`, `contracts/`, `quickstart.md` all generated). Regenerate `tasks.md` with `/speckit-tasks` once this plan is approved, since `tasks.md` currently predates these design artifacts.

## Summary

Build Sobie v1 as one Next.js + TypeScript PWA backed by Supabase. All money rules live in a pure TypeScript **engine** package with no I/O, so they can be unit-tested and replayed against the September 2026 answer key before any screen exists. The app layer reads and writes Supabase (Postgres with row-level security) and calls the engine to compute balances, periods and statements. Screens follow the prototype.

Build order: engine → database and auth → Money (accounts, envelopes) → Spend → Payroll budget → Cards → Account → polish.

## Technical Context

**Language/Version**: TypeScript (strict), Node LTS

**Primary Dependencies**: Next.js (App Router), React, Tailwind CSS, Supabase JS client and auth helpers (`@supabase/ssr`), Zod for input validation, a PWA manifest + service worker (app shell only, no offline data)

**Storage**: Supabase Postgres; migrations in `supabase/migrations`; row-level security on every table by `household_id`

**Testing**: Vitest (engine unit tests, answer-key replay, DB policy tests against a local Supabase), Playwright (end-to-end at 390 px and 1280 px)

**Target Platform**: Modern mobile and desktop browsers; installable PWA; hosted on Vercel

**Project Type**: Web application (single Next.js app with an internal engine package)

**Performance Goals**: Spend screen interactive in under 2 s on a mid-range phone over 4G; engine recompute of a full month under 50 ms

**Constraints**: Integer minor units only; UTC storage; online only; no real financial data in the repo

**Scale/Scope**: A few households; about 10k transactions per household per year; 6 main screens and 7 forms

## Constitution Check

| Principle | How the plan meets it |
| --- | --- |
| I. Minor units | `Money` type = `{ amount: bigint-safe integer, currency }`; a lint rule bans `number` arithmetic on money outside `engine/money.ts`; conversion uses half-up rounding to the currency's decimals |
| II. Ledger-derived | No balance columns; balances are SQL views or engine functions over `transactions` |
| III. Locked history | DB trigger refuses update/delete when `occurred_at < now() - interval '1 month'`; engine treats those rows as archived |
| IV. Confirm + undo | Money-moving actions go through a confirm form; undo = a compensating write offered in the toast for 10 s |
| V. Only allocated money pays | Engine `canPayStatement()` gate used by the server action and the UI |
| VI. Locked budgets | `payrolls.moved_at` set → trigger refuses changes to its `budget_items` |
| VII. UTC | `timestamptz` everywhere; user time zone stored on the profile and applied only in formatting |
| VIII. Household-scoped | Every table has `household_id`; RLS policy `household_id = current_household()` |
| IX. Test-first | Each rule ID gets failing Vitest tests before implementation; answer-key replay in CI |

Gate: passes; no violations to justify.

**Post-design re-check** (after Phase 0/1 artifacts below): still passes. `research.md` §6 and `data-model.md`'s Validation rules/State transitions add a second, DB-trigger layer under the engine-level checks for III and VI rather than weakening either; `contracts/server-actions.md`'s confirm/undo shape matches IV exactly; no new violation introduced.

## Project Structure

### Documentation (this feature)

```text
specs/001-sobie-v1/
├── spec.md          # Approved spec
├── plan.md          # This file
├── research.md      # Phase 0: technical decisions and rationale
├── data-model.md    # Phase 1: tables, keys, RLS, validation rules, state transitions
├── contracts/       # Phase 1: engine API, server actions, export endpoints
├── quickstart.md    # Phase 1: local setup + per-story validation scenarios
└── tasks.md         # Draft task list (predates Phase 0/1 — regenerate with /speckit-tasks)
```

### Source Code (repository root)

```text
app/                      # Next.js App Router
├── (auth)/sign-in/       # Google sign-in
├── (app)/spend/          # Spend screen
├── (app)/cards/
├── (app)/budget/
├── (app)/money/
├── (app)/more/           # history, installments, setup, settings, account
└── api/export/           # CSV export route
components/               # UI pieces ported from the prototype (hero cards, tiles, sheets, chips)
lib/
├── engine/               # Pure money rules, no I/O
│   ├── money.ts          # minor units, conversion, rounding
│   ├── ledger.ts         # balances by account/envelope
│   ├── periods.ts        # spending periods and splits (SP-1..3)
│   ├── rollover.ts       # SP-3, SP-4
│   ├── payroll.ts        # PB-*
│   ├── cards.ts          # cut-offs, statements, installments, repeats (CC-1..6)
│   └── allocation.ts     # CC-7..9
├── db/                   # Supabase queries, typed
├── actions/              # Server actions: validate (Zod) → engine check → write
└── format.ts             # currency and time-zone formatting
supabase/
├── migrations/
└── seed.sql              # Anonymised demo data matching the prototype
tests/
├── engine/               # Vitest unit tests named by rule ID
├── answer-key/           # September 2026 replay (anonymised fixtures)
├── db/                   # RLS and trigger tests against local Supabase
└── e2e/                  # Playwright
```

**Structure Decision**: One Next.js app with the engine as an internal folder (`lib/engine`) rather than a separate backend. The engine has no imports from Next.js or Supabase, so it stays pure and testable.

## Key Design Notes

- **Statements** are not stored; a charge stores its card and date, and the engine derives the statement from the card's cut-off day (CC-1). Installments and repeats are stored as a plan row and expanded by the engine into one charge per cut-off or month (CC-2, CC-3); allocations of individual occurrences are stored separately.
- **Card budget** = the sum of a payroll's card-bill items; usage is summed from charges paid by that budget (PB-6, CC-5).
- **Paying a statement** writes ledger transactions out of For CC Payment for the allocated amount only (CC-9).
- **Delete account** sets `households.deleted_at`; a scheduled job (Supabase cron) purges after 30 days; sign-in within 30 days clears it (AC-5).
- **Import** is an optional upload that parses the spreadsheet in the browser and posts normalised rows; never automatic (AC-4).

## Answer Key

The owner extracts September 2026 from accounts-v2-2026.xlsx with a script that replaces names and descriptions with placeholders and keeps dates, amounts, envelopes and accounts. Fixtures (`tests/answer-key/2026-09.json`) hold the inputs and the expected month-end balances. The spreadsheet itself stays outside the repo.

## Complexity Tracking

None.
