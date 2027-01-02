# Tasks: Sobie v1

**Input**: [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Status**: Draft for owner approval. Regenerated from the completed Phase 0/1 design (prior draft predated `research.md`, `contracts/` and the full `data-model.md`).

**Tests**: Required, not optional — constitution IX (NON-NEGOTIABLE) mandates a failing Vitest named by rule ID before any business-rule code, and the September 2026 answer key must reproduce its balances to the centavo before any money rule merges.

**Organization**: Grouped by user story, in spec.md's priority order (US1 P1 → US5 P5). Every task is one branch and one pull request.

**Format**: `[ID] [P?] [Story] Description — done when`. `[P]` = can run in parallel with other `[P]` tasks in the same phase (different files, no unmet dependency). Story tags: US1 Money/ledger, US2 Spend, US3 Payroll budget, US4 Cards, US5 Account, US6 Future spendable (added after US5, priority P3 despite the number — see spec.md; T115). A constrained field is cited as `data-model.md``Entity.field`; a contract is cited as `contracts/server-actions.md``actionName` or `contracts/engine-api.md``fn()`.

## Phase 1: Setup

- [X] T001 Create the Next.js + TypeScript app (strict mode, ESLint, Prettier) at the repo root — done when `npm run build` passes
- [X] T002 [P] Add Tailwind with the prototype's theme tokens (colours, Fredoka + Inter, radii) in `app/globals.css`'s `@theme` block (Tailwind v4 is CSS-first; no `tailwind.config.ts`) — done when a sample page matches the prototype's Spend header
- [X] T003 [P] Add Vitest and Playwright with npm scripts (`vitest.config.mts`, `playwright.config.ts`) — done when an empty test suite runs in both
- [X] T004 [P] Add GitHub Actions CI (`.github/workflows/ci.yml`): lint, type-check, Vitest, Playwright — done when CI runs on a pull request
- [X] T005 [P] Add the Supabase CLI config (`supabase/config.jsonc`; the installed CLI's current default format, not `config.toml`) and a local stack — done when `npx supabase start` and `npx supabase db reset` work (documented in `quickstart.md`)

## Phase 2: Foundational (blocks all user stories)

**Purpose**: The engine and the schema/auth/UI-shell every story is built on. No story work starts until this phase is done.

### Engine: money and ledger

- [X] T010 Write failing tests for money in `tests/engine/money.test.ts`: minor units, half-up conversion per `data-model.md``currencies.decimals` (0–3), formatting with `−₱` (constitution I)
- [X] T011 Implement `lib/engine/money.ts` (`convert`, `add`/`subtract`, `formatMoney` per `contracts/engine-api.md`) — done when T010 passes
- [X] T012 Write failing tests for ledger balances in `tests/engine/ledger.test.ts`: by `data-model.md``transactions.account_id`, by `transactions.envelope_id`, by the (envelope, account) pair, converted to pesos (EN-1, EN-2)
- [X] T013 Implement `lib/engine/ledger.ts` (`accountBalance`, `envelopeBalance`, `envelopeAccountBreakdown`, `moneyTabTotals` per `contracts/engine-api.md`; `moneyTabTotals` also takes an `envelopes` list so `byFundGroup` can group by `envelope_groups`, which the original signature omitted) — done when T012 passes

### Database and auth

- [X] T020 Migrations in `supabase/migrations/` for `households` (`owner_user_id`, `deleted_at`), `profiles` (`user_id`, `household_id`, `display_name`, `time_zone`), `currencies` (`code`, `symbol`, `rate_to_base_micro`, `decimals`), `banks` (`name`), `accounts` (`bank_id`, `name`, `currency`, `liquidity`), `envelope_groups` (`name`, `sort`), `envelopes` (`group_id`, `name`, `kind`, `starts_on`, `rolls_into_envelope_id`, `rolls_into_account_id`), `transactions` (`occurred_at`, `envelope_id`, `account_id`, `amount`, `currency`, `kind`, `description`, `category_id`, `link_id`), `categories` (`name`, `icon`), `settings` (`low_daily_threshold`, `streak_target`) — done when `supabase db reset` applies cleanly
- [X] T021 RLS policies and `current_household()` function in `supabase/migrations/`, enforcing `household_id` immutable-after-insert and equal to `current_household()` on every table above (constitution VIII); tests in `tests/db/rls.test.ts` proving one household cannot read another's rows — done when DB tests pass
- [X] T022 Trigger in `supabase/migrations/` refusing `UPDATE`/`DELETE` on `transactions` when `data-model.md``transactions.occurred_at` is more than one month old (constitution III), with a test in `tests/db/history-lock.test.ts` — done when the test passes
- [X] T023 Google sign-in (`app/(auth)/sign-in/page.tsx`) and a trigger on `auth.users` that creates the `households` row (`data-model.md``households.owner_user_id`) and `profiles` row (`user_id`, `household_id`) on first sign-in (AC-1) — done when a Playwright test in `tests/e2e/sign-in.spec.ts` signs in; per owner decision, this uses Supabase's local admin API (magic-link token redeemed server-side) rather than a real Google consent screen, matching research.md's recommendation to avoid real Google OAuth in CI
- [X] T024 App shell in `components/shell/`: bottom bar under 900 px, sidebar at 900 px and above, toast-with-undo component, form-sheet component (the shared UI for every `contracts/server-actions.md` undo action: `undoTransaction`, `undoStatementPayment`, `undoAllocateCharge`, `undoMoveToActual`) — done when e2e screenshots in `tests/e2e/shell.spec.ts` match the prototype at 390 px and 1280 px

**Checkpoint**: Schema, auth, engine primitives and the shell exist — user stories can now be built.

---

## Phase 3: User Story 1 — Accounts, envelopes and the ledger (Priority: P1) 🎯 MVP

**Goal**: Set up banks, accounts (each in a currency) and envelopes, so every peso recorded lands in an envelope inside a specific account and envelope totals always match bank balances.

**Independent Test**: Create accounts and envelopes, record money in and out, and check the Money tab totals and each envelope's per-account amounts. Run the September 2026 answer key and compare balances to the centavo.

- [X] T030 [US1] Currencies settings in `app/(app)/more/settings/currencies/page.tsx` and `lib/actions/currencies.ts` (`deleteCurrency`): rate and `data-model.md``currencies.decimals`; refuse deleting the base currency or one referenced by any `accounts.currency` (EN-3, EN-4)
- [X] T031 [US1] Accounts view (`app/(app)/money/page.tsx`, accounts tab) and `lib/actions/accounts.ts` (`createAccount`) grouped by bank with totals by `data-model.md``accounts.liquidity` (EN-5)
- [X] T032 [US1] Funds view (`app/(app)/money/page.tsx`, funds tab) by `data-model.md``envelope_groups.name`/`sort`, showing each envelope's per-account amounts from `envelopes.kind` (EN-1)
- [X] T033 [US1] `moveBetweenEnvelopes` action in `lib/actions/envelopes.ts`, writing the paired transfer via `data-model.md``transactions.link_id`, keeping each account's total unchanged (EN-2)
- [X] T034 [US1] Setup guide (`app/(app)/more/setup/page.tsx`) for a new household: banks → accounts → envelopes (`data-model.md``envelopes.starts_on` for a pending envelope) → spendable (card step deferred to US4/T060, once the `cards` table exists)
- [X] T035 [US1] Owner-run anonymising extractor script (`scripts/extract-answer-key.ts`) that turns September 2026 into `tests/answer-key/2026-09.json` — done when the owner confirms the fixture holds no names
- [X] T036 [US1] Answer-key replay test in `tests/answer-key/2026-09.test.ts` for account and envelope balances via `lib/engine/ledger.ts` — done when it passes to the centavo (SC-001)

**Checkpoint**: Money tab is fully functional and independently testable against the answer key.

---

## Phase 4: User Story 2 — Spend from spendable envelopes (Priority: P2)

**Goal**: See how much I can spend per day, log spending from an envelope and account, add money, and roll leftovers over at each split date after confirming.

**Independent Test**: With spendable envelopes set up, log spending and adding money, check the per-day figure and mood, then run a rollover and confirm the carried-over amounts.

- [X] T040 [US2] Write failing tests in `tests/engine/periods.test.ts` for spending periods with the 15-day month-end split (SP-3), then implement `lib/engine/periods.ts` (`buildSpendingPeriods`, `currentPeriod` per `contracts/engine-api.md`)
- [X] T041 [US2] Write failing tests in `tests/engine/periods.test.ts` for per-day allowance, `data-model.md``envelopes.starts_on` pending exclusion, and mood (SP-1, SP-2, SP-7), then implement `perDayAllowance`/`isEnvelopePending`/`mood` in `lib/engine/periods.ts`
- [X] T042 [US2] Spend screen (`app/(app)/spend/page.tsx`) hero, projection chart and envelope tiles in `components/spend/`
- [X] T043 [US2] Add-transaction form (`components/spend/add-transaction-sheet.tsx`) calling `lib/actions/transactions.ts` (`logSpend`, `addMoney`, `undoTransaction`), writing `data-model.md``transactions.amount`/`occurred_at`/`description`/`category_id` (SP-5, SP-6)
- [X] T044 [US2] Rollover confirm screen (`components/spend/rollover-sheet.tsx`) and `lib/engine/rollover.ts` (`planRollover`, `applyRollover`), honoring `data-model.md``envelopes.rolls_into_envelope_id`/`rolls_into_account_id`, wired to `lib/actions/rollover.ts` (`previewRollover`, `confirmRollover`) (SP-3, SP-4)
- [X] T045 [US2] Recent spending by day (`components/spend/recent-spending.tsx`) and History screen (`app/(app)/more/history/page.tsx`)
- [X] T046 [US2] Settings screen (`app/(app)/more/settings/page.tsx`) editing `data-model.md``settings.low_daily_threshold`/`streak_target` (SP-7) — done when changing the threshold updates the Spend mood live

**Checkpoint**: Spend is usable end-to-end; US1 still works independently.

---

## Phase 5: User Story 3 — Payroll budget (Priority: P3)

**Goal**: Budget each payroll — income, items in sections, leftover to a spendable — then move it to actual, tick off the bank transfers, and the budget locks.

**Independent Test**: Budget a payroll, move it to actual, verify envelope balances and the transfer list, then try to edit a locked item.

- [X] T050 [US3] Migrations in `supabase/migrations/` for `payrolls` (`pay_date`, `moved_at`, `leftover_envelope_id`), `budget_sections` (`payroll_id`, `name`, `sort`, `color`), `budget_items` (`section_id`, `name`, `amount`, `target_kind`, `target_envelope_id`, `account_id`), `transfers` (`payroll_id`, `from_account_id`, `to_account_id`, `amount`, `done_at`), with a trigger refusing `UPDATE`/`DELETE` on `budget_items` once the parent `payrolls.moved_at` is set (PB-4, constitution VI)
- [X] T051 [US3] Write failing tests in `tests/engine/payroll.test.ts` for leftover and move-to-actual writes and the transfer list (PB-2, PB-3), then implement `lib/engine/payroll.ts` (`leftover`, `isPayrollLocked`, `planMoveToActual`, `cardCoverageWindow` per `contracts/engine-api.md`)
- [X] T052 [US3] Budget screen (`app/(app)/budget/page.tsx`): payroll switcher, `data-model.md``budget_sections.sort`/`color` reorder, item form editing `budget_items.amount`/`target_kind`, via `lib/actions/budget.ts` (`upsertBudgetItem`, `reorderSections`, `changePayrollDate`) (PB-1, PB-5)
- [X] T053 [US3] Move-to-actual flow (`components/budget/move-to-actual-sheet.tsx`) and transfers checklist ticking `data-model.md``transfers.done_at`, via `lib/actions/budget.ts` (`moveToActual`, `tickTransfer`, `undoMoveToActual`) (PB-3, IV)

**Checkpoint**: US1, US2 and US3 all work independently; payroll fills real envelopes.

---

## Phase 6: User Story 4 — Credit cards (Priority: P4)

**Goal**: Record card charges (one time, monthly, installments, or Decide later), see each card's billed and building-up statements, allocate unallocated charges, and mark statements paid from For CC Payment.

**Independent Test**: Add charges across cut-offs, check statement membership, allocate, and mark paid; verify For CC Payment and undo.

- [X] T060 [US4] Migrations in `supabase/migrations/` for `cards` (`name`, `bank_id`, `cutoff_day`, `due_offset_days`), `card_charges` (`card_id`, `charged_on`, `amount`, `description`, `category_id`, `pay_source`, `source_envelope_id`, `source_account_id`, `budget_item_id`, `installments`, `repeat_monthly`), `charge_allocations` (`charge_id`, `occurrence_index`, `pay_source`, `source_envelope_id`, `source_account_id`, `budget_item_id`), `statement_payments` (`card_id`, `cutoff_on`, `paid_at`, `amount`, unique on `card_id`+`cutoff_on`)
- [X] T061 [US4] Write failing tests in `tests/engine/cards.test.ts` for `data-model.md``cards.cutoff_day` clamping and statement membership (CC-1, CC-6), then implement `clampCutoff`/`statementFor`/`statementStatus` in `lib/engine/cards.ts`
- [X] T062 [US4] Write failing tests for `card_charges.installments`/`repeat_monthly` expansion (CC-2, CC-3), then implement `expandChargeOccurrences` in `lib/engine/cards.ts`
- [X] T063 [US4] Write failing tests for card budget per payroll and over-budget rules (PB-6, CC-5), then implement `cardBudgetRemaining` in `lib/engine/cards.ts`
- [X] T064 [US4] Write failing tests for allocation and the pay gate (CC-4, CC-7, CC-8, CC-9), then implement `allocate`/`canMarkStatementPaid`/`planMarkPaid` in `lib/engine/allocation.ts`
- [X] T065 [US4] Card charge form (`components/cards/add-charge-sheet.tsx`) with pay-with options, repeat and installments, calling `lib/actions/cards.ts` (`addCardCharge`) — `data-model.md``card_charges.pay_source` and `budget_item_id` (required when `pay_source = 'card_budget'`, per `contracts/server-actions.md`)
- [X] T066 [US4] Cards screen (`app/(app)/cards/page.tsx`): rust hero (Paid from / By pay account, Left/Used), statements to pay, building up, colour legend, in `components/cards/`
- [X] T067 [US4] Allocate sheet (`components/cards/allocate-sheet.tsx`, writing `data-model.md``charge_allocations.occurrence_index`/`pay_source` rows) and Mark-as-paid (writing `statement_payments`), via `lib/actions/cards.ts` (`allocateCharge`, `undoAllocateCharge`, `markStatementPaid`, `undoStatementPayment`)
- [X] T068 [US4] Charges list with card filter (`components/cards/charges-table.tsx`) and per-statement CSV export route `app/api/cards/[cardId]/statements/[cutoffOn]/export/route.ts` per `contracts/export-api.md` (CC-10)
- [X] T069 [US4] Answer-key replay test in `tests/answer-key/2026-09.test.ts` for card statements and For CC Payment

**Checkpoint**: US1–US4 all work independently; cards are fully wired to envelopes and payroll budgets.

---

## Phase 7: User Story 5 — Account (Priority: P5)

**Goal**: Sign in with Google, get a private empty budget, set my name and time zone, export my data, and delete my account with a 30-day grace period.

**Independent Test**: Sign in with a new Google account, confirm empty data and the setup guide, change time zone, export, delete and sign back in within 30 days.

- [X] T070 [US5] Account tab (`app/(app)/more/account/page.tsx`) editing `data-model.md``profiles.display_name`/`time_zone` via `lib/actions/account.ts` (`updateProfile`) (AC-2)
- [X] T071 [US5] Export-everything route `app/api/export/route.ts` per `contracts/export-api.md`, streaming one row per `transactions` row (AC-3)
- [X] T072 [US5] Optional spreadsheet import (`components/account/import-sheet.tsx`, `lib/actions/account.ts``requestImport`) — never runs automatically (AC-4)
- [X] T073 [US5] Delete account (`components/account/delete-account-sheet.tsx`, `lib/actions/account.ts``deleteAccount`/`cancelDelete`) setting `data-model.md``households.deleted_at`, plus the scheduled purge job (research.md §9) for 30 days out (AC-5, IV)

**Checkpoint**: All five user stories work independently end-to-end.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T080 [P] PWA manifest (`public/manifest.json`), icons and install prompt; offline banner (`components/shell/offline-banner.tsx`) blocks saves
- [X] T081 [P] Accessibility pass across `components/`: labels, focus order, contrast, 44 px targets
- [ ] T082 [P] Vercel prod deploy against the prod Supabase project
- [X] T083 Full `tests/e2e/` run at 390 px and 1280 px (SC-004)
- [X] T084 [US4] Add a UI/action to create a credit card (`lib/actions/cards.ts` `createCard`, a card-creation sheet under `components/cards/`): T060-T069 built charge-logging/allocation/payment assuming a card already exists, but nothing lets a user create one — the only way `cards` rows exist today is a direct DB insert in test scripts (CC-1)
- [X] T085 Manually verify T084 (credit card creation) on staging (https://sobie-git-staging-doilie.vercel.app) once `update-staging.yml` has run against this PR's merge, before T082's prod deploy
- [X] T086 Fix stale form defaults in `components/cards/add-charge-sheet.tsx` and `components/spend/add-transaction-sheet.tsx`: `useRef`'s initializer only runs once at mount, so a card/envelope/account created after the sheet first mounted with an empty list was never written into `formRef.current` even though its `<select>` visually showed it as selected — found via T085 staging test `charge-1` (create a card, then immediately log a charge to it, fails with "Enter a card and a positive amount."); fixed by re-syncing list-dependent defaults against current props on every form open (CC-1, SP-5, SP-6)
- [X] T087 [P] Build a reusable combobox (`components/shared/combobox.tsx`): a text input that filters a given option list as you type, keyboard-navigable (arrows, Enter, Escape), matching `inputStyle`/`labelStyle` — done when it's a drop-in replacement for a plain `<select>` of `{ id, name }` options (UX-1)
- [X] T088 [P] `createCategory` action in `lib/actions/categories.ts` per `contracts/server-actions.md``createCategory` and `data-model.md``categories.name` (unique per household, case/space-insensitive — UX-2) — done when calling it twice with the same name (any case/spacing) returns the same category both times
- [X] T089 Replace the Category `<select>` in `components/spend/add-transaction-sheet.tsx` and `components/cards/add-charge-sheet.tsx` with the T087 combobox, offering "Create “X”" for a typed name with no match and calling T088's `createCategory` before save to resolve its id (UX-2) — done when saving with a brand-new category name creates it once and tags the transaction/charge with it
- [X] T090 Replace the remaining item-picker `<select>`s (Card and Envelope/Account in `add-charge-sheet.tsx`, Envelope/Account in `add-transaction-sheet.tsx`, Bank in `add-card-sheet.tsx`, Budget item in `add-charge-sheet.tsx`/`allocate-sheet.tsx`) with the T087 combobox (UX-1) — done when typing in each narrows its options and Playwright confirms selection still writes the right id on save

## Phase 9: Gaps found after the initial plan

Everything from here on was found after Phase 8 shipped, not planned up front: closing the SC-002 automated-test gap, fixing a stale redirect, and a run of UI gaps (missing paths to add a currency, seed a fund envelope, move between envelopes, and the Settings/Setup guide naming/duplication the last few surfaced) found by actually using the app and reading manual staging test-plan notes. Each task below cites the rule ID(s) it closes or fixes.

- [X] T091 Fix `app/auth/callback/route.ts`'s post-login redirect: a returning user (at least one bank already set up) was still sent to `/money`, a leftover from before Spend existed — extract the decision into `lib/auth/post-login-redirect.ts` (`decidePostLoginRedirect`), tested in `tests/post-login-redirect.test.ts`, and send them to `/spend` instead, matching spec.md's "Spend is the app's home screen" (AC-1)
- [X] T092 Close the SC-002 gap for SP-5/SP-6: a reusable seeded-household Playwright helper (`tests/e2e/helpers/household.ts`, factored out of `tests/e2e/sign-in.spec.ts`'s admin-API magic-link pattern) and `tests/e2e/spend.spec.ts` covering `logSpend` (debits the chosen envelope and account) and `addMoney` (credits both) — done when both pass against a seeded household and the helper is reused by T093-T096
- [X] T093 Close the SC-002 gap for PB-5: `tests/e2e/budget.spec.ts` covering `changePayrollDate` — done when changing a payroll's date is confirmed via the UI/DB to shift its availability window
- [X] T094 Close the SC-002 gap for CC-10: `tests/e2e/cards.spec.ts` covering the per-statement CSV export route — done when the downloaded file has one row per charge plus a total row
- [X] T095 Close the SC-002 gap for AC-2/AC-3/AC-4/AC-5: `tests/e2e/account.spec.ts` covering `updateProfile` (display name), the export route (row count matches ledger transactions), that import never runs by itself, and `deleteAccount` + the purge job (backdating `deleted_at` past the 30-day grace period rather than waiting); the grace-period restore decision itself (AC-5) was extracted into `lib/auth/delete-grace-period.ts` (`isWithinGracePeriod`), tested in `tests/delete-grace-period.test.ts`, mirroring T091's `decidePostLoginRedirect` extraction since the real `/auth/callback` sign-in path is still only drivable with a real Google OAuth code
- [X] T096 Close the SC-002 gap for UX-1/UX-2: `tests/e2e/combobox.spec.ts` covering type-to-filter narrowing on an item-picker combobox and the create-vs-reuse category flow (a brand-new name offers "Create "X""; an existing name in a different case/spacing reuses it) — done when SC-002 holds for every rule ID in spec.md
- [X] T097 Fix the missing path to add a currency: a new household starts with zero currencies (no seed, no UI link), so the Setup guide's Add account sheet has nothing to offer in its currency field and `createAccount` is refused with "That currency does not exist yet."; add a Currencies section to `components/setup/SetupGuide.tsx` (reusing `lib/actions/currencies.ts``upsertCurrency`) before Accounts, gate "Add account" on at least one currency existing, and add a Currencies link from `components/settings/GeneralSettings.tsx` to the existing `/more/settings/currencies` page per spec.md's UI table (EN-3, EN-4)
- [X] T098 Fix the missing path to seed a fund envelope: `addMoney` (SP-6) is envelope-kind-agnostic, but `app/(app)/spend/page.tsx` only ever hands `AddTransactionSheet` its spendable envelopes, so a fund envelope (e.g. Emergency) could never receive a first balance; widen the "Add money" tab in `components/spend/add-transaction-sheet.tsx` to list every envelope (reusing the page's existing `allEnvelopes` query), keeping the "Spend" tab spendable-only, with a Playwright test confirming money lands in a fund envelope with no payroll set up (EN-1, SP-6)
- [X] T099 Build the Money screen's "move between envelopes" action (EN-2): spec.md's UI table has called for it since the start, and `moveBetweenEnvelopes` (T033) has existed since then too, but nothing in `components/money/` ever called it; add `components/money/MoveMoneySheet.tsx` wired into `app/(app)/money/page.tsx`, with a Playwright test covering a successful move and the insufficient-balance refusal
- [X] T100 Add an "Add money" action to the Money screen itself (EN-1, SP-6): T098 fixed `addMoney` reaching fund envelopes, but the only place to call it is still Spend's Add transaction sheet, a detour from the screen that actually shows fund envelopes; add `components/money/AddMoneySheet.tsx` (envelope/account/amount, reusing `addMoney`) next to T099's Move money button in `app/(app)/money/page.tsx`, with a Playwright test confirming it credits the chosen envelope and account
- [X] T101 Merge Settings into Setup, renamed "Setup": move the two preference fields (low daily threshold, streak target — `lib/actions/settings.ts` `updateSettings`) from `components/settings/GeneralSettings.tsx` into `components/setup/SetupGuide.tsx`; upgrade its Currencies section to support edit/delete (reusing `lib/actions/currencies.ts` `upsertCurrency`/`deleteCurrency`, matching `components/settings/CurrenciesSettings.tsx`'s now-redundant sheet), so it's feature-complete and the separate `/more/settings` and `/more/settings/currencies` routes, `components/settings/`, and the More-menu's "Settings" entry can all be deleted; rename the screen itself from "Setup" (guide wording dropped) in both the More-menu label and the page's own heading; update spec.md's UI table (More row) to drop "Settings" from Holds
- [X] T102 Make a fund's expenses reachable from the Money screen (EN-1): `components/money/FundsView.tsx` only ever showed a fund envelope's balance and a static per-account subtext line, with no way to see what it was actually spent on; drop that subtext, make each fund row a button that opens a sheet listing its expenses (amount < 0 transactions, reusing `components/more/history-list.tsx`'s `HistoryList`/`HistoryEntry`), built from a widened `transactions` query in `app/(app)/money/page.tsx`
- [X] T103 Split the combined Money tab into its own Accounts and Envelopes tabs (EN-5): the Money screen's Accounts/Funds pill sub-tabs (`components/money/MoneyTabs.tsx`) made funds feel like an afterthought to accounts, per a staging test-plan note; retire `app/(app)/money/` and `MoneyTabs.tsx`, split into `app/(app)/accounts/page.tsx` (banks/accounts, `AccountsView`) and `app/(app)/envelopes/page.tsx` (fund groups, renamed `components/money/FundsView.tsx` → `EnvelopesView.tsx`, plus T100/T099's Add money/Move money actions); add a new "envelopes" `TabKey`/nav entry in `components/shell/types.ts`/`RoutedAppShell.tsx` with a new icon (not from the prototype, which only ever had one combined Money tab - noted as a deviation in spec.md's UI section)
- [X] T104 Rename the Envelopes tab to "Stash" (EN-5), per a staging test-plan note: rename `app/(app)/envelopes/` → `app/(app)/stash/`, `components/money/EnvelopesView.tsx` → `StashView.tsx`, the `"envelopes"` `TabKey` → `"stash"` in `components/shell/types.ts`/`RoutedAppShell.tsx` (icon unchanged), `tests/e2e/envelopes.spec.ts` → `stash.spec.ts`; update spec.md's literal tab-name references (UI section, EN-5 row, US1 acceptance scenario/Independent Test, the EN-2 edge case bullet) while leaving the Scope table's domain-area "Envelopes" row and the "Envelopes and money" rule-section heading as the underlying fund-envelope domain terms they are, not the tab's display name
- [X] T105 Broaden a tapped fund's pop-up to every transaction and add a clickable per-account balance table (EN-1), per a staging test-plan note: `app/(app)/stash/page.tsx`'s `envelopeRow` drops T102's `amount < 0` filter (now every transaction, `negative` set per row) and adds an `accounts` breakdown (`lib/engine/ledger.ts`'s `envelopeAccountBreakdown`, already existed but unused since T102 dropped the old per-account subtext); `components/money/StashView.tsx`'s detail sheet renders that breakdown as a table above the transaction list, each row opening a small Add money/Add expense toggle sheet (reusing `addMoney`/`logSpend`) scoped to that envelope+account
- [X] T106 Add an "Add expense" action to the Stash screen itself (EN-1), per the same staging test-plan note as T105: recording an expense against a fund envelope required a detour through Spend, the same gap T100 fixed for adding money; add `components/money/AddExpenseSheet.tsx` (envelope/account/amount, reusing the already envelope-kind-agnostic `logSpend`) next to `app/(app)/stash/page.tsx`'s existing Add money/Move money buttons, with a Playwright test confirming it logs spending against the chosen envelope and account
- [X] T107 Show each envelope's per-account balances as chip buttons directly in the Stash group listing (EN-1), per owner feedback: T105's per-account table was reachable only after tapping into an envelope's detail sheet first; `components/money/StashView.tsx` now also renders one small chip per `envelope.accounts` entry right under the envelope's row in the group listing, reusing T105's `openAccountSheet` (Add money/Add expense scoped to that envelope+account) so the detail sheet is no longer the only path to it
- [X] T109 [EN-5] Rename the "Stash" tab to "Envelopes", reverting toward the pre-T104 name now that T110-T114 broaden the screen to cover every envelope kind, not just funds: route `app/(app)/stash/` → `app/(app)/envelopes/`, `components/money/StashView.tsx` → `EnvelopesView.tsx`, the `"stash"` `TabKey` → `"envelopes"` in `components/shell/types.ts`/`RoutedAppShell.tsx`, `tests/e2e/stash.spec.ts` → `envelopes.spec.ts`; update spec.md's literal tab-name references — pure rename, no behavior change
- [X] T110 [EN-1] Add a read-only "Spendable" group to the Envelopes screen below the fund groups, listing every `kind: "spendable"` envelope (name + total + plain, non-clickable per-account subtotal lines via `envelopeAccountBreakdown`, same as a fund envelope's display); no per-line actions on this group — adding money or logging an expense against a spendable envelope still goes through the screen's existing envelope-agnostic `AddMoneySheet`/`AddExpenseSheet` (their `envelopes` prop is already unfiltered, so this needed no new action code)
- [X] T111 [SP-1] Move `components/spend/SpendHero.tsx` onto the Envelopes screen, above the existing liquidity `MoneyHero`; remove it from `app/(app)/spend/page.tsx`, including its empty-state `AddPaydayButton` card (Spend still computes just enough of the period check to gate its own Rollover action, without the full hero data)
- [X] T112 [EN-1, EN-2, EN-6] Replace T107's clickable per-account chips with four action icons per fund envelope row (Add money, Add expense, Move, View transactions) in `components/money/EnvelopesView.tsx`; plain subtotal lines remain under each envelope. Add money/Add expense now open scoped to the envelope with an Account dropdown (T105/T107's `openAccountSheet` was scoped to one pre-picked account; this generalizes it). View transactions drops T105's per-account table from the detail sheet (redundant now that accounts are always visible in the listing) and shows only the transaction list. A new Move icon opens one sheet with two tabs: "Between accounts" (new capability - add `moveBetweenAccounts` next to `moveBetweenEnvelopes` in `lib/actions/envelopes.ts`, mirroring its same-envelope/different-account transfer pattern) and "To envelope" (reuses existing `moveBetweenEnvelopes`, pre-filling the envelope you tapped from); whichever tab doesn't apply (fewer than 2 accounts, or no other envelope) is disabled and the sheet opens on the other
- [X] T113 Move the rollover action (`components/spend/rollover-sheet.tsx`) from Spend onto the Budget screen (`app/(app)/budget/page.tsx`); remove it from `app/(app)/spend/page.tsx` along with the now-unused period-check it only kept to gate that action (SP-1's forecast hero and its Add-a-payday empty state already moved to Envelopes in T111; Budget already has its own `AddPaydayButton` in its no-payroll empty state, so there's nothing left to move for that half)
- [X] T114 Retire the Spend tab now that T110-T113 have moved everything off it except the recent-spending feed: fold `components/spend/recent-spending.tsx` into the History screen (`app/(app)/more/history/page.tsx`) scoped to spendable envelopes same as today, remove `app/(app)/spend/`, drop the `"spend"` `TabKey`/nav entry from `components/shell/types.ts`/`RoutedAppShell.tsx`, and update spec.md's Scope table, UI table and US2's Independent Test/tab references accordingly. Also, discovered while implementing: `components/money/AddExpenseSheet.tsx` (the envelope-agnostic "Add expense" sheet already on Envelopes) had no Category field, unlike the `AddTransactionSheet` it replaces here - give it one (with create-on-the-fly, UX-2) so that capability isn't lost; the post-login redirect (`lib/auth/post-login-redirect.ts`) and `/auth/callback` route move from `/spend` to `/envelopes`, the new home screen; `EnvelopeTiles.tsx` and `add-transaction-sheet.tsx` (only ever used by the now-deleted Spend page) are deleted rather than left unused
- [X] T115 [US6] Migration in `supabase/migrations/` for Future Spendable (FS-1): `data-model.md``envelopes.kind` add `future_spendable`, plus `release_target_envelope_id` (references `envelopes`, must point to a `spendable`-kind row) and `release_offset_days` (default 15), both required when `kind = 'future_spendable'` and null otherwise; `data-model.md``transactions.release_on` (nullable date); `data-model.md``budget_items.target_kind` add `future_spendable`, constrained the same way `envelope`/`spendable` already are (`target_envelope_id` set, `account_id` null), with a check that the target envelope is itself `future_spendable`-kind
- [X] T120 [US6] Write failing tests in `tests/engine/payroll.test.ts` extending `BudgetItem.targetKind`/`planMoveToActual` (`contracts/engine-api.md``payroll.ts`) to stamp `EnvelopeFill.releaseOn` from a payroll's `payDate` + the target envelope's `release_offset_days` (FS-1), and in `tests/engine/periods.test.ts` for `projectedAllowance` (FS-3); then implement both in `lib/engine/payroll.ts` and `lib/engine/periods.ts`. Write failing tests in `tests/engine/future-spendable.test.ts` for `planRelease` (`contracts/engine-api.md``future-spendable.ts`), then implement `lib/engine/future-spendable.ts`, mirroring `lib/engine/rollover.ts`'s pure-plan-then-write-batch shape (FS-2)
- [X] T121 [US6] Wire `lib/actions/payroll.ts`'s `moveToActual` to pass each future-spendable-targeting item's envelope offset into `planMoveToActual` (T120) and persist `EnvelopeFill.releaseOn` onto the written `transactions.release_on` (FS-1); add `releaseFutureSpendable` to a new `lib/actions/future-spendable.ts` per `contracts/server-actions.md`, calling `lib/engine/future-spendable.ts`'s `planRelease` and refusing a line whose amount exceeds that account's current envelope balance (FS-2)
- [X] T122 [US6] Budget screen (`app/(app)/budget/page.tsx`, `components/budget/`): extend the budget item form's target picker to offer Future Spendable envelopes alongside envelope/spendable/card_bill targets (FS-1); extend the envelope create/edit form to set `release_target_envelope_id`/`release_offset_days` when creating a `future_spendable`-kind envelope; show each Future Spendable envelope's current per-account balance on this screen (it doesn't appear on Envelopes, matching how `card_budget` envelopes surface on Cards, not Envelopes) with a "Release" button
- [X] T123 [US6] Release sheet (`components/budget/release-future-spendable-sheet.tsx`): one line per account currently holding a balance in the Future Spendable envelope, each with an amount (defaulting to the full balance) and a target-account picker (defaulting to the same account) into the envelope's `release_target_envelope_id`, plus one shared, editable transfer date (defaulting to today) for every line in that release; calls `releaseFutureSpendable` (T121) (FS-2). Combined into the same branch/PR as T122: a "Release" button with no sheet behind it isn't a usable intermediate state, so the screen and the sheet it opens shipped together.
- [X] T124 [US6] Extend the Envelopes screen's `SpendHero` (`app/(app)/envelopes/page.tsx`, `components/spend/SpendHero.tsx`) to show the next spending period's projected per-day rate (via `projectedAllowance`, T120) alongside today's, fed by every Future Spendable envelope's not-yet-released, `release_on`-dated balances and that period's own not-yet-moved payroll budget items (FS-3)
- [X] T116 Reorder the Envelopes screen per owner feedback: the liquidity `MoneyHero` (totals card) moves above the per-day `SpendHero` in `app/(app)/envelopes/page.tsx`, swapping their stacking order; the read-only Spendable section in `components/money/EnvelopesView.tsx` moves to render before the fund groups instead of after, so it's always the first envelope group/section shown
- [X] T117 [EN-1, EN-2, EN-6] Fix per owner feedback: a brand-new envelope with no balance yet has no way to add money to it directly, because T110 made the Spendable section read-only (no per-row icons, unlike fund rows) - relying solely on the screen-wide Add money/Add expense/Move buttons at the top of the Envelopes screen, which need the envelope found in a combobox first rather than tapped directly. Give spendable envelope rows in `components/money/EnvelopesView.tsx` the same four action icons (Add money, Add expense, Move, View transactions) that fund rows already have, reusing the same row markup/handlers (`openEnvelopeAmountSheet`, `openMoveSheet`, `openDetail`) for both - the backing data shape is already identical (`envelopeRow` builds both fund and spendable rows the same way) and `moveBetweenAccounts`/`moveBetweenEnvelopes`/`addMoney`/`logSpend` are all already envelope-kind-agnostic, so this is a rendering-only change
- [X] T118 [SP-5, SP-6] Fix per owner feedback: (a) `addMoney`/`logSpend` (`lib/actions/transactions.ts`) already accept an optional `description`, but no form exposes it - add a Description text field (optional, same styling as Amount) to `components/money/AddMoneySheet.tsx`'s and `components/money/AddExpenseSheet.tsx`'s `Fields`, and to `components/money/EnvelopesView.tsx`'s per-row `EnvelopeAmountFields`, threading it through each `handleSave`/`handleEnvelopeAmountSave` to the action call; (b) replace `AddMoneyIcon`/`AddExpenseIcon` in `components/money/EnvelopesView.tsx` (currently a bare +/- in a circle, easy to misread as increment/decrement) with clearer up-arrow/down-arrow icons (money in vs. money out), reused by the fund and spendable rows alike
- [X] T119 [SP-5, SP-6] Fix per owner feedback: the Envelopes screen's per-row Add money/Add expense sheet (`EnvelopeAmountFields`/`openEnvelopeAmountSheet` in `components/money/EnvelopesView.tsx`) only differentiated its two modes by which tab was filled, both in the same amber - give the sheet a mode-specific title (`"Add money \u00b7 {envelope.name}"` vs. `"Add expense \u00b7 {envelope.name}"`, recomputed on every `openEnvelopeAmountSheet(envelope, mode, ...)` call) and colour the active tab green (`#166A52`, the same credit-green `history-list.tsx` already uses for incoming money) for Add money vs. the form's usual dark (`#1B1B1F`) for Add expense, instead of both reusing the shared amber `primaryButtonStyle`
- [X] T125 Replace the placeholder generic-mail app icon with the "Tilted envelope mark" logo chosen from a set of options explored in a Claude Artifact design canvas: SpendHero's own envelope body and tilt (`components/spend/SpendHero.tsx`'s mascot shape), face removed, on an amber rounded-square background, so the app icon reads as the same character as the in-app mascot without freezing it on one mood. Regenerates `app/favicon.ico`, `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png` (padded to the maskable safe zone), and `public/apple-touch-icon.png` (flat, no rounding - iOS applies its own) via a new `scripts/generate-icons.mjs`, checked in so the icon set can be regenerated if the mark changes

## Dependencies & Execution Order

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup; blocks every user story. Its Engine and Database/auth tracks have no dependency on each other and can run in parallel.
- **US1 (Phase 3)**: depends on Foundational only.
- **US2 and US3 (Phases 4–5)**: each depends on Foundational + US1 (need accounts/envelopes); independent of each other, can run in parallel.
- **US4 (Phase 6)**: depends on US1 (envelopes/For CC Payment) and US3 (`budget_items` for the card budget, PB-6).
- **US5 (Phase 7)**: depends on Foundational (auth) + US1 (ledger, for export); independent of US2–US4.
- **Polish (Phase 8)**: depends on whichever stories are in scope for the release.
- **Gaps found after the initial plan (Phase 9)**: depends on whichever of US1–US5/Polish each task fixes or extends; tasks within the phase are otherwise independent of each other unless noted.

```
Setup → Foundational → US1 → { US2, US3 } → US4 → US5 → Polish → Gaps found after the initial plan
```

## Parallel Example: User Story 1

```bash
# After Foundational is done, these can run together:
Task: "T030 Currencies settings"
Task: "T031 Accounts view"
Task: "T032 Funds view"
# T033 depends on T031/T032's schema use (same tables) but is a separate file (lib/actions/envelopes.ts) and can be built in parallel once T020 (migrations) is done.
```

## Implementation Strategy

**MVP first**: Setup → Foundational → US1, then stop and validate against the September 2026 answer key (T036) before building Spend. This is the smallest deployable slice that proves constitution II (ledger-derived balances) end-to-end.

**Incremental delivery**: US1 → US2 → US3 → US4 → US5, each checkpointed and independently demoable, matching plan.md's build order (engine → database/auth → Money → Spend → Payroll budget → Cards → Account → polish).

**Parallel team strategy**: once Foundational is done, US2 and US3 can be staffed in parallel (no shared files); US4 and US5 wait on US3 and US1 respectively as noted above.
