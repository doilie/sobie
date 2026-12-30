# Tasks: Sobie v1

**Status**: Draft for owner approval. Regenerate or refine with `/speckit-tasks` after the plan is approved.

**Format**: `[ID] [P?] [Story] Description — done when`. `[P]` = can run in parallel with other `[P]` tasks in the same phase. Story tags: US1 Money/ledger, US2 Spend, US3 Payroll budget, US4 Cards, US5 Account.

Every task is one branch and one pull request. Tests named by rule ID are written first and must fail before the code that makes them pass.

## Phase 1: Setup

- [ ] T001 Create the Next.js + TypeScript app (strict mode, ESLint, Prettier) at the repo root — done when `npm run build` passes
- [ ] T002 [P] Add Tailwind with the prototype's theme tokens (colours, Fredoka + Inter, radii) — done when a sample page matches the prototype's Spend header
- [ ] T003 [P] Add Vitest and Playwright with npm scripts — done when an empty test suite runs in both
- [ ] T004 [P] Add GitHub Actions CI: lint, type-check, Vitest, Playwright — done when CI runs on a pull request
- [ ] T005 [P] Add the Supabase CLI config and a local stack — done when `supabase start` and `supabase db reset` work (documented in quickstart.md)

## Phase 2: Foundational engine (blocks all stories)

- [ ] T010 Write tests for money: minor units, half-up conversion per decimals 0–3, formatting with `−₱` — done when tests fail for the right reason
- [ ] T011 Implement `lib/engine/money.ts` — done when T010 passes
- [ ] T012 Write tests for ledger balances by account, by envelope, by (envelope, account), converted to pesos (EN-1, EN-2) — done when failing
- [ ] T013 Implement `lib/engine/ledger.ts` — done when T012 passes
- [ ] T014 Write the anonymising extractor script (run by the owner locally) that turns September 2026 into `tests/answer-key/2026-09.json` — done when the owner confirms the fixture holds no names
- [ ] T015 Answer-key replay test for account and envelope balances — done when it passes to the centavo (SC-001)

## Phase 3: Database and auth (blocks all stories)

- [ ] T020 Migrations for households, profiles, currencies, banks, accounts, envelope groups, envelopes, transactions, categories, settings — done when `db reset` applies cleanly
- [ ] T021 RLS policies and `current_household()`; tests that one household cannot read another's rows — done when DB tests pass
- [ ] T022 Trigger locking transactions older than one month (constitution III) with a test — done when the test passes
- [ ] T023 Google sign-in; first sign-in creates a household and profile (AC-1) — done when a Playwright test signs in with a test Google user against the dev project
- [ ] T024 App shell: bottom bar under 900 px, sidebar at 900 px and above, toast with Undo, form sheet component — done when e2e screenshots match the prototype at 390 px and 1280 px

## Phase 4: US1 Money (accounts, envelopes, currencies)

- [ ] T030 [US1] Currencies settings with rate and decimals; refuse deleting base or used currencies (EN-3, EN-4)
- [ ] T031 [US1] Accounts view grouped by bank with liquid / long-term / invested totals (EN-5)
- [ ] T032 [US1] Funds view by envelope group with per-account amounts (EN-1)
- [ ] T033 [US1] Move between envelopes, keeping account totals (EN-2)
- [ ] T034 [US1] Setup guide for a new household (banks → accounts → envelopes → spendable → card)

## Phase 5: US2 Spend

- [ ] T040 [US2] Engine: spending periods with the 15-day month-end split (SP-3) — tests first
- [ ] T041 [US2] Engine: per-day allowance, pending envelopes, mood (SP-1, SP-2, SP-7) — tests first
- [ ] T042 [US2] Spend screen hero, projection chart and envelope tiles
- [ ] T043 [US2] Add transaction form (spend and add money) with undo (SP-5, SP-6)
- [ ] T044 [US2] Rollover confirm screen and engine (SP-3, SP-4)
- [ ] T045 [US2] Recent spending by day and History screen
- [ ] T046 [US2] Settings: edit low daily spend threshold and streak target, from More → Settings (SP-7) — done when changing the threshold updates the Spend mood live

## Phase 6: US3 Payroll budget

- [ ] T050 [US3] Migrations for payrolls, sections, items, transfers with the lock trigger (PB-4)
- [ ] T051 [US3] Engine: leftover and move-to-actual writes, transfer list (PB-2, PB-3) — tests first
- [ ] T052 [US3] Budget screen: payroll switcher, sections, item form, reorder (PB-1)
- [ ] T053 [US3] Move to actual flow and transfers checklist; editable payroll date (PB-3, PB-5)

## Phase 7: US4 Cards

- [ ] T060 [US4] Migrations for cards, card charges, charge allocations, statement payments
- [ ] T061 [US4] Engine: cut-off clamping and statement membership (CC-1, CC-6) — tests first
- [ ] T062 [US4] Engine: installments and monthly repeats (CC-2, CC-3) — tests first
- [ ] T063 [US4] Engine: card budget per payroll and over-budget rules (PB-6, CC-5) — tests first
- [ ] T064 [US4] Engine: allocation and pay gate (CC-4, CC-7, CC-8, CC-9) — tests first
- [ ] T065 [US4] Card charge form with pay-with options, repeat and installments
- [ ] T066 [US4] Cards screen: rust hero (Paid from / By pay account, Left/Used), statements to pay, building up, legend
- [ ] T067 [US4] Allocate sheet (per charge) and Mark as paid with undo
- [ ] T068 [US4] Charges list with card filter, statement charges table and CSV export (CC-10)
- [ ] T069 [US4] Answer-key replay for card statements and For CC Payment

## Phase 8: US5 Account

- [ ] T070 [US5] Account tab: display name, time zone (AC-2)
- [ ] T071 [US5] Export everything as CSV (AC-3)
- [ ] T072 [US5] Optional spreadsheet import (AC-4)
- [ ] T073 [US5] Delete account with 30-day grace and scheduled purge (AC-5)

## Phase 9: Polish

- [ ] T080 [P] PWA manifest, icons and install prompt; offline banner blocks saves
- [ ] T081 [P] Accessibility pass: labels, focus order, contrast, 44 px targets
- [ ] T082 [P] Vercel prod deploy against the prod Supabase project
- [ ] T083 Full e2e run at 390 px and 1280 px (SC-004)

## Dependencies

Phase 1 → Phase 2 and Phase 3 (in parallel) → US1 → US2 and US3 (in parallel) → US4 (needs US1 and US3) → US5 → Polish.
