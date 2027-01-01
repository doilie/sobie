# Data Model: Sobie v1

**Status**: Draft for owner approval. All tables have `id uuid`, `household_id uuid`, `created_at timestamptz`, and RLS `household_id = current_household()`. Money columns are `bigint` minor units with a `currency` code.

| Table | Key columns | Notes |
| --- | --- | --- |
| households | `owner_user_id`, `deleted_at` | One per Google user in v1; `deleted_at` starts the 30-day grace (AC-5) |
| profiles | `user_id`, `household_id`, `display_name`, `time_zone` | Email comes from Supabase auth (AC-2) |
| currencies | `code`, `symbol`, `rate_to_base_micro`, `decimals` | Base currency PHP; rate stored as an integer in millionths; decimals 0–3 (EN-3, EN-4) |
| banks | `name` | |
| accounts | `bank_id`, `name`, `currency`, `liquidity` (`liquid`, `long_term`, `invested`) | (EN-5) |
| envelope_groups | `name`, `sort` | Funds tabs such as Savings, Travel |
| envelopes | `group_id`, `name`, `kind` (`spendable`, `fund`, `cc_payment`, `card_budget`, `future_spendable`), `starts_on`, `rolls_into_envelope_id`, `rolls_into_account_id`, `release_target_envelope_id`, `release_offset_days` | Pending until `starts_on` (SP-2); the last two only apply to `future_spendable` (FS-1) |
| transactions | `occurred_at`, `envelope_id`, `account_id`, `amount`, `currency`, `kind`, `description`, `category_id`, `link_id`, `release_on` | The ledger; positive in, negative out; `link_id` pairs both sides of a move; locked after one month (constitution III); `release_on` is the planned (not actual) release date, set only on inflows into a `future_spendable` envelope (FS-1, FS-3) |
| categories | `name`, `icon` | Created in Settings or on the fly while logging a transaction/charge (UX-2) |
| payrolls | `pay_date`, `moved_at`, `leftover_envelope_id` | Locked when `moved_at` is set (PB-4) |
| budget_sections | `payroll_id`, `name`, `sort`, `color` | (PB-1) |
| budget_items | `section_id`, `name`, `amount`, `target_kind` (`envelope`, `card_bill`, `spendable`, `future_spendable`), `target_envelope_id`, `account_id` | Card-bill items form the payroll's card budget (PB-6); a `future_spendable` item targets a `future_spendable` envelope the same way an `envelope`/`spendable` item targets those kinds (FS-1) |
| transfers | `payroll_id`, `from_account_id`, `to_account_id`, `amount`, `done_at` | Checklist after move to actual (PB-3) |
| cards | `name`, `bank_id`, `cutoff_day`, `due_offset_days` | Cut-off 29–31 clamps to month end (CC-1) |
| card_charges | `card_id`, `charged_on`, `amount`, `description`, `category_id`, `pay_source` (`envelope`, `card_budget`, `outside`, `unallocated`), `source_envelope_id`, `source_account_id`, `budget_item_id`, `installments`, `repeat_monthly` | A plan row; the engine expands installments and repeats (CC-2, CC-3) |
| charge_allocations | `charge_id`, `occurrence_index`, `pay_source`, `source_envelope_id`, `source_account_id`, `budget_item_id` | Allocation of a single occurrence (CC-7) |
| statement_payments | `card_id`, `cutoff_on`, `paid_at`, `amount` | Marks a statement paid; its ledger rows come out of For CC Payment (CC-9) |
| settings | `low_daily_threshold`, `streak_target` | Mood and alerts (SP-7) |

## Validation rules

Enforced by Zod at the server-action boundary (`contracts/server-actions.md`) and, where marked, also by a Postgres constraint/trigger as a second layer (research.md §6).

| Entity | Rule | Rule ID |
| --- | --- | --- |
| `currencies` | `decimals` is an integer 0–3; cannot delete the base currency or a currency referenced by any `accounts` row | EN-3, EN-4 |
| `accounts` | `liquidity` ∈ `{liquid, long_term, invested}`; `currency` must reference an existing `currencies.code` | EN-5 |
| `envelopes` | `kind` ∈ `{spendable, fund, cc_payment, card_budget, future_spendable}`; if `starts_on` is set and in the future, excluded from spendable totals until that date (SP-2); `rolls_into_envelope_id` must not reference itself; `kind = 'future_spendable'` requires `release_target_envelope_id` (must reference a `spendable`-kind envelope) and `release_offset_days` ≥ 0 (default 15); both are null for every other `kind` | SP-2, EN-1, FS-1 |
| `transactions` | `amount` ≠ 0; `occurred_at` ≤ now; **DB trigger**: `UPDATE`/`DELETE` refused when `occurred_at < now() - interval '1 month'`; `release_on` is set only when `envelope_id` references a `future_spendable` envelope and `kind = 'add_money'`, null otherwise | III, FS-1 |
| `payrolls` | **DB trigger**: once `moved_at` is set, `UPDATE`/`DELETE` on its `budget_items` is refused | PB-4, VI |
| `budget_items` | `amount` ≥ 0; `target_kind` ∈ `{envelope, card_bill, spendable, future_spendable}`; exactly one of `target_envelope_id`/`account_id` set per `target_kind`; `target_kind = 'future_spendable'` requires `target_envelope_id` to reference a `future_spendable`-kind envelope | PB-1, PB-6, FS-1 |
| `cards` | `cutoff_day` is an integer 1–31 (29–31 clamp to month end at read time, not stored differently — CC-1); `due_offset_days` ≥ 0 | CC-1 |
| `card_charges` | `installments` ≥ 1 when set; `installments` and `repeat_monthly` are mutually exclusive; `pay_source` ∈ `{envelope, card_budget, outside, unallocated}`; `pay_source = 'card_budget'` requires `budget_item_id` | CC-2, CC-3, CC-4 |
| `charge_allocations` | `occurrence_index` ≥ 0 and < the parent charge's expanded occurrence count | CC-7 |
| `categories` | `name` required, max 60 chars; unique per household compared without regard to case or surrounding spaces — creating with a name that already matches returns the existing row instead of a duplicate | UX-2 |
| `statement_payments` | one row per `(card_id, cutoff_on)`; cannot be created while any occurrence on that statement is `unallocated` | CC-8, CC-9 |
| all tables | `household_id` is immutable after insert (no cross-household re-parenting); every row's `household_id` must equal `current_household()` (RLS, not just a check constraint) | VIII |

## State transitions

- **`transactions`** — `active → archived`. Transitions automatically, by date, the first time `occurred_at` passes one month old; no explicit status column, the trigger computes it from `now()` (constitution III). Archived rows are read-only.
- **`payrolls`** — `open → moved`. One-way, set by `moveToActual` (PB-3); `moved_at` going from `null` to a timestamp locks every `budget_items` row under it (PB-4). No transition back to `open`.
- **`envelopes`** — `pending → active`. Implicit: an envelope with `starts_on` in the future is `pending` (excluded from spendable totals, SP-2); it becomes `active` the moment `starts_on` is today or past, with no write needed — this is computed at read time by `lib/engine/periods.ts`'s `isEnvelopePending`, not a stored status.
- **`card_charges` occurrences** — `unallocated → allocated (one of: envelope / card_budget / outside)`. Set per occurrence by `allocateCharge` (CC-7); an occurrence can be re-allocated to a different source before its statement is paid, but not after (see next transition).
- **statement (derived, keyed by `card_id` + `cutoff_on`)** — `building_up → billed → paid`. `building_up`→`billed` happens automatically at the cut-off date (CC-6, computed, not stored). `billed → paid` is one-way via `markStatementPaid`, gated on every occurrence being allocated (CC-8); blocked otherwise. `undoStatementPayment` reverses `paid → billed` only within the undo window (constitution IV).
- **`households`** — `active → deleted (soft) → purged (hard)`. `deleteAccount` sets `deleted_at` (`active → deleted`); signing in again while `deleted_at` is within 30 days clears it (`deleted → active`, AC-5); the scheduled purge job (research.md §9) performs `deleted → purged` (hard delete of all rows) once `deleted_at` is more than 30 days old, and that transition cannot be reversed.
- **`future_spendable` envelope balance** — `staged → released`, per account, manually. A `future_spendable` envelope's balance in a given account starts `staged` the moment a budget item targeting it is moved to actual (FS-1); `releaseFutureSpendable` (FS-2) moves some or all of that account's balance to `released` by writing a same-amount-out/same-amount-in transaction pair into a target account on the envelope's `release_target_envelope_id`, at an owner-chosen date - there is no automatic or date-triggered transition, and nothing marks the originating inflow as released (its `release_on` stays as the planned date it always was; "how much is still staged" is read straight off the envelope's current per-account balance, same as any other envelope).
