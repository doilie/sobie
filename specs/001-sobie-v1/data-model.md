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
| envelopes | `group_id`, `name`, `kind` (`spendable`, `fund`, `cc_payment`, `card_budget`), `starts_on`, `rolls_into_envelope_id`, `rolls_into_account_id` | Pending until `starts_on` (SP-2) |
| transactions | `occurred_at`, `envelope_id`, `account_id`, `amount`, `currency`, `kind`, `description`, `category_id`, `link_id` | The ledger; positive in, negative out; `link_id` pairs both sides of a move; locked after one month (constitution III) |
| categories | `name`, `icon` | |
| payrolls | `pay_date`, `moved_at`, `leftover_envelope_id` | Locked when `moved_at` is set (PB-4) |
| budget_sections | `payroll_id`, `name`, `sort`, `color` | (PB-1) |
| budget_items | `section_id`, `name`, `amount`, `target_kind` (`envelope`, `card_bill`, `spendable`), `target_envelope_id`, `account_id` | Card-bill items form the payroll's card budget (PB-6) |
| transfers | `payroll_id`, `from_account_id`, `to_account_id`, `amount`, `done_at` | Checklist after move to actual (PB-3) |
| cards | `name`, `bank_id`, `cutoff_day`, `due_offset_days` | Cut-off 29–31 clamps to month end (CC-1) |
| card_charges | `card_id`, `charged_on`, `amount`, `description`, `category_id`, `pay_source` (`envelope`, `card_budget`, `outside`, `unallocated`), `source_envelope_id`, `source_account_id`, `budget_item_id`, `installments`, `repeat_monthly` | A plan row; the engine expands installments and repeats (CC-2, CC-3) |
| charge_allocations | `charge_id`, `occurrence_index`, `pay_source`, `source_envelope_id`, `source_account_id`, `budget_item_id` | Allocation of a single occurrence (CC-7) |
| statement_payments | `card_id`, `cutoff_on`, `paid_at`, `amount` | Marks a statement paid; its ledger rows come out of For CC Payment (CC-9) |
| settings | `low_daily_threshold`, `streak_target` | Mood and alerts (SP-7) |
