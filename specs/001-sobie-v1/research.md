# Research: Sobie v1

**Status**: Phase 0 output. Resolves the technical choices behind `plan.md`'s Technical Context. No `NEEDS CLARIFICATION` markers remained in the Technical Context, so this file records the rationale and alternatives behind each choice already made, plus the open implementation questions those choices still leave for the task phase.

## 1. Money representation

- **Decision**: Minor units as JavaScript `number` (safe integer), wrapped in a branded `Money { amount: number; currency: string }` type inside `lib/engine/money.ts`. A lint rule (custom ESLint rule or `no-restricted-syntax`) forbids `+ - * /` on raw numbers typed as money outside that file.
- **Rationale**: v1's scale (a few households, ~10k transactions/household/year) keeps every amount far under `Number.MAX_SAFE_INTEGER` (2^53). `number` avoids `bigint`'s friction with `JSON.stringify`, Postgres `numeric`/`bigint` round-tripping through `pg` and Supabase JS (which returns `bigint` columns as strings), and Zod schemas. Postgres column type is `bigint` regardless, so the ceiling is enforced at the DB layer too.
- **Alternatives considered**: `bigint` end-to-end — rejected for v1 because it complicates JSON transport (no native JSON support) and Zod validation for no real benefit at this scale; revisit only if scope grows past safe-integer range. Arbitrary-precision decimal library (`decimal.js`) — rejected, money is never fractional once in minor units, so a decimal library adds a dependency with no value.

## 2. Currency conversion and rounding

- **Decision**: User-entered rate to PHP stored as an integer in millionths (`rate_to_base_micro`, per `data-model.md`). Conversion multiplies minor units by the rate, divides by 1,000,000, and rounds half-up to the target currency's decimals (constitution I).
- **Rationale**: Storing the rate as an integer (not `numeric`/`float`) keeps the conversion path entirely in integer arithmetic until the single rounding step, matching constitution I ("rounding happens once, at conversion"). Millionths give six significant digits of rate precision, enough for manually-entered rates like ₱0.39/¥1 or ₱56.1234/$1.
- **Alternatives considered**: Postgres `numeric` column for the rate — rejected because it reintroduces floating-decimal semantics into a code path the constitution says must be integer-only; converting `numeric` to a JS number for engine math would also risk precision loss silently.

## 3. Engine purity and boundary

- **Decision**: `lib/engine/*` has zero imports from `next`, `react`, `@supabase/*`, or any I/O library. Every engine function takes plain data (rows already fetched) and returns plain data; server actions in `lib/actions/` do the fetch → engine call → write sequence.
- **Rationale**: Constitution IX requires rule-ID tests to run before any screen exists; purity is what makes that possible — Vitest can import `lib/engine` directly with no Supabase connection, no Next.js runtime, and no mocking. The September 2026 answer-key replay (SC-001) also needs to run as a plain Vitest file.
- **Alternatives considered**: Rules as Postgres functions/triggers only — rejected as the primary location (still used for the hard locks: history lock, budget lock, per constitution III/VI, as a defense-in-depth layer), because SQL is harder to unit-test rule-by-rule and the owner's answer key is a TypeScript-friendly JSON fixture, not a SQL fixture.

## 4. Next.js data/mutation pattern

- **Decision**: Server Actions (`"use server"` functions in `lib/actions/`) are the single mutation path from every form/sheet. Each action: parses input with a Zod schema, loads the rows the engine needs, calls the relevant pure engine function(s) to validate/compute, then writes via the Supabase server client. Reads use React Server Components with typed Supabase queries; no client-side data-fetching library (no SWR/React Query) needed for v1's scale.
- **Rationale**: Server Actions give one enforcement point per mutation (matches constitution IV: "money never moves unconfirmed" — the confirm step is a distinct action, e.g. `confirmRollover`, called only after the confirm screen). Co-locating validation this way also makes `contracts/server-actions.md` a meaningful, testable boundary.
- **Alternatives considered**: A traditional REST/`app/api/*` layer for every mutation — rejected as redundant ceremony for a single first-party client; kept only for `app/api/export/route.ts`, which is a genuine file-download endpoint (CC-10, AC-3), not a data mutation.

## 5. Auth and household scoping

- **Decision**: Supabase Auth with Google as the only provider (`@supabase/ssr` for cookie-based sessions in the App Router). A Postgres function `current_household()` reads `auth.uid()`, joins through `profiles`, and returns the caller's `household_id`; every RLS policy filters on it. First sign-in is handled by a Postgres trigger on `auth.users` insert that creates the `households` and `profiles` rows (AC-1).
- **Rationale**: Matches constitution VIII exactly (household-scoped now, shareable later without migration) and keeps the "first sign-in creates a household" rule atomic and server-side rather than racy client-side logic.
- **Alternatives considered**: Creating the household/profile from a server action on first load — rejected; a trigger is atomic with the auth row insert and cannot be skipped by a client that errors out after sign-in but before the profile-creation call.

## 6. History lock and budget lock enforcement

- **Decision**: Two layers: (a) a Postgres `BEFORE UPDATE OR DELETE` trigger on `transactions` that raises when `occurred_at < now() - interval '1 month'` (constitution III), and a trigger on `budget_items` that raises when the parent payroll's `moved_at` is set (constitution VI); (b) the same checks duplicated as pure engine predicates (`isLocked(transaction, now)`, `isPayrollLocked(payroll)`) used by server actions so the UI can show "refused" before even attempting the write.
- **Rationale**: The constitution's NON-NEGOTIABLE items get a DB-level guarantee that holds even against a bug in application code, while the engine-level predicate keeps the business rule testable in Vitest without a database and gives the UI a synchronous answer for disabling edit controls.
- **Alternatives considered**: Trigger-only — rejected, fails constitution IX's requirement that the rule have a Vitest unit test independent of the DB. Application-only — rejected, a direct Supabase write (or a future script) could bypass it.

## 7. Statement derivation (cards)

- **Decision**: No `statements` table. A card charge stores only `card_id`, `charged_on`, and its plan fields (installments/repeat). `lib/engine/cards.ts` derives, for any date, which statement (`cutoff_on`) a charge belongs to (CC-1, with the 29–31 clamp to month end) and expands an installment/repeat plan row into one virtual occurrence per cut-off (CC-2, CC-3). `statement_payments` records only the act of marking a statement paid.
- **Rationale**: Per plan.md's Key Design Notes — this keeps "billed" vs "building up" (CC-6) as a pure function of today's date and each card's cut-off day, so a statement's displayed charges can never drift from the charges table, matching constitution II (balances/derived views come from the ledger/source rows, no separate stored total to go stale).
- **Alternatives considered**: Materializing a `statements` row per card per cut-off, generated by a scheduled job — rejected, adds a sync job that could fall behind and a second source of truth for which charges belong to which statement.

## 8. PWA / offline strategy

- **Decision**: App-shell-only PWA (installable, manifest + a minimal service worker that caches static assets/shell), no offline data read or write. Network status is detected client-side (`navigator.onLine` + a lightweight Supabase ping) and surfaced as the "app is offline, saves blocked" banner (spec Edge Cases).
- **Rationale**: Spec and constitution explicitly scope v1 to online-only; a full offline-write PWA would need conflict resolution for money rules the constitution doesn't define yet (e.g., two offline edits to the same locked transaction).
- **Alternatives considered**: `next-pwa`/Workbox with a data-caching strategy — rejected for v1; revisit only if a later spec adds offline support. A hand-rolled minimal service worker (install + shell caching only) is enough and avoids pulling in a Workbox dependency.

## 9. Scheduled account purge

- **Decision**: `households.deleted_at` is set immediately on delete (soft-hide, AC-5). A daily Supabase Cron job (`pg_cron` + a `SECURITY DEFINER` SQL function, or a scheduled Edge Function if pg_cron is unavailable on the plan tier) hard-deletes households where `deleted_at < now() - interval '30 days'`. Sign-in while `deleted_at` is set and within 30 days clears it and restores access.
- **Rationale**: Matches AC-5's two-sided behavior (restore on day 10, fresh start after day 30) without a long-lived foreground process; Supabase's built-in cron is already present on the Free plan referenced in spec Assumptions.
- **Alternatives considered**: A Vercel Cron hitting an API route — viable fallback if `pg_cron` turns out unavailable on the project's plan; kept as a documented fallback, not the default, to avoid a second scheduling system.

## 10. CSV export

- **Decision**: `app/api/export/route.ts` (AC-3) and the per-statement export (CC-10) both stream CSV built server-side (no client library) from a typed row-to-CSV formatter in `lib/format.ts`, using RFC 4180 quoting.
- **Rationale**: Keeps the export's row count provably equal to the ledger query it's generated from (AC-3's acceptance check), and avoids shipping a CSV library to the client bundle for an action users take rarely.
- **Alternatives considered**: A client-side CSV library (e.g., generating the file in the browser from already-fetched rows) — rejected for the full export (AC-3), since "every transaction" may exceed what's reasonable to hold in browser memory/state at once; fine in principle for a single statement's CSV (CC-10), but kept server-side too for one consistent code path.

## 11. Time zone handling

- **Decision**: Store all timestamps as Postgres `timestamptz` (always UTC on disk); format for display using the IANA zone in `profiles.time_zone` (default `Asia/Manila`) with the `Intl.DateTimeFormat` API (no extra date-time dependency). Calendar-only fields (`pay_date`, `cutoff_day`) are stored as plain dates/day-of-month, not timestamps, so they don't shift with time zone (constitution VII).
- **Rationale**: `Intl` is built into Node/the browser and sufficient for formatting a stored UTC instant into a zone; no need for Luxon/date-fns-tz given v1 only *displays* in a zone, it doesn't do zone-aware arithmetic beyond simple date math already covered by `lib/engine/periods.ts` and `cards.ts`.
- **Alternatives considered**: `date-fns-tz` or `Luxon` — kept as a fallback if `Intl` formatting proves awkward for a specific locale/calendar edge case; not pulled in up front to avoid an unneeded dependency.

## 12. Testing stack specifics

- **Decision**: Vitest for `tests/engine` (one file per engine module, test names citing rule IDs), `tests/answer-key` (single replay test asserting balances to the centavo), and `tests/db` (RLS/trigger tests run against `supabase start`'s local Postgres via the `pg` or `postgres` client, using a service-role key to set up fixtures and an anon/user-scoped key to assert denial). Playwright for `tests/e2e` at two fixed viewports (390 px, 1280 px per SC-004), using a seeded test Google account or Supabase's local auth test helpers to avoid real Google OAuth in CI.
- **Rationale**: Matches constitution IX and the CI requirement (constitution: "Tests ... run in CI on every pull request"). Running `tests/db` against the local Supabase stack (not a shared dev project) keeps CI deterministic and avoids cross-PR interference.
- **Alternatives considered**: Mocking the Supabase client for RLS tests — rejected; RLS correctness can only be proven against real Postgres policies, not a mock.

## 13. Future Spendable release

- **Decision**: Releasing a Future Spendable envelope's balance into its target spendable is a manual, owner-triggered action (`releaseFutureSpendable`, FS-2), not a scheduled job. `envelopes.release_offset_days` only computes the *planned* `release_on` date stamped on the inflow transaction (FS-1), which the forecast (FS-3) reads; nothing reads it to move money automatically.
- **Rationale**: The owner transfers the matching money between their own real bank accounts by hand and on their own timing, then reflects that in Sobie afterward - a cron job moving ledger money on a fixed schedule would drift out of sync with reality and double-book nothing, but would still be the wrong money-handling story for how this actually gets used. This also sidesteps needing any "already released" state beyond what the envelope's ordinary per-account ledger balance already tells you (§9's purge job is an unrelated, genuinely date-triggered case - the owner's household isn't the one doing that transfer by hand).
- **Alternatives considered**: A daily `pg_cron` job mirroring §9's account-purge pattern, matching FS-2's original "once that date arrives" wording - rejected after the owner clarified they always do the real transfer manually, which made the date a plan to release against rather than a trigger to act on.

## Open questions carried into tasks

These don't block planning but should be settled while writing the specific task's tests:

- Whether CI can run real Google OAuth end-to-end (T023) or needs a Supabase test-user/service-role bypass for the Playwright sign-in test — likely the latter, confirm when writing T023.
- Exact ESLint rule (custom plugin vs. a documented code-review check) to enforce "no raw-number math on `Money`" — pick whichever is less friction when T011 is written; the plan leaves it as either, not required to decide ahead.
