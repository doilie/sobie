-- T060 [US4]: cards (CC-1..CC-10). A card has a cut-off day and a due offset; charges plan
-- against it (with optional installments/repeat), occurrences are allocated to a pay source,
-- and a statement (card_id + cutoff_on, derived - not a stored status) is marked paid once
-- every occurrence on it is allocated.

create table cards (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  bank_id uuid not null references banks (id) on delete restrict,
  name text not null,
  cutoff_day integer not null check (cutoff_day between 1 and 31),
  due_offset_days integer not null default 0 check (due_offset_days >= 0),
  created_at timestamptz not null default now()
);
create index cards_household_id_idx on cards (household_id);

create table card_charges (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  card_id uuid not null references cards (id) on delete cascade,
  charged_on date not null,
  amount bigint not null check (amount > 0),
  description text not null,
  category_id uuid references categories (id) on delete set null,
  pay_source text not null check (pay_source in ('envelope', 'card_budget', 'outside', 'unallocated')),
  source_envelope_id uuid references envelopes (id) on delete restrict,
  source_account_id uuid references accounts (id) on delete restrict,
  budget_item_id uuid references budget_items (id) on delete restrict,
  installments integer check (installments >= 1),
  repeat_monthly boolean not null default false,
  created_at timestamptz not null default now(),
  -- CC-2, CC-3: an installment plan and a monthly repeat are mutually exclusive.
  check (not (installments is not null and repeat_monthly)),
  -- CC-4: the default pay source for every occurrence of this charge, mirroring the
  -- per-occurrence choice charge_allocations stores once an occurrence is allocated.
  check (
    (pay_source = 'envelope' and source_envelope_id is not null and budget_item_id is null and source_account_id is null)
    or
    (pay_source = 'card_budget' and budget_item_id is not null and source_envelope_id is null and source_account_id is null)
    or
    (pay_source = 'outside' and source_account_id is not null and source_envelope_id is null and budget_item_id is null)
    or
    (pay_source = 'unallocated' and source_envelope_id is null and budget_item_id is null and source_account_id is null)
  )
);
create index card_charges_card_id_idx on card_charges (card_id);

create table charge_allocations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  charge_id uuid not null references card_charges (id) on delete cascade,
  occurrence_index integer not null check (occurrence_index >= 0),
  pay_source text not null check (pay_source in ('envelope', 'card_budget', 'outside')),
  source_envelope_id uuid references envelopes (id) on delete restrict,
  source_account_id uuid references accounts (id) on delete restrict,
  budget_item_id uuid references budget_items (id) on delete restrict,
  created_at timestamptz not null default now(),
  -- An occurrence can be re-allocated to a different source before its statement is paid
  -- (CC-7); one row per occurrence, upserted on re-allocation.
  unique (charge_id, occurrence_index),
  check (
    (pay_source = 'envelope' and source_envelope_id is not null and budget_item_id is null and source_account_id is null)
    or
    (pay_source = 'card_budget' and budget_item_id is not null and source_envelope_id is null and source_account_id is null)
    or
    (pay_source = 'outside' and source_account_id is not null and source_envelope_id is null and budget_item_id is null)
  )
);
create index charge_allocations_charge_id_idx on charge_allocations (charge_id);

create table statement_payments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  card_id uuid not null references cards (id) on delete cascade,
  cutoff_on date not null,
  paid_at timestamptz not null default now(),
  amount bigint not null check (amount >= 0),
  created_at timestamptz not null default now(),
  unique (card_id, cutoff_on)
);
create index statement_payments_card_id_idx on statement_payments (card_id);

alter table cards enable row level security;
create policy cards_all on cards for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

alter table card_charges enable row level security;
create policy card_charges_all on card_charges for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

alter table charge_allocations enable row level security;
create policy charge_allocations_all on charge_allocations for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

alter table statement_payments enable row level security;
create policy statement_payments_all on statement_payments for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

grant select, insert, update, delete on cards to authenticated;
grant select, insert, update, delete on card_charges to authenticated;
grant select, insert, update, delete on charge_allocations to authenticated;
grant select, insert, update, delete on statement_payments to authenticated;

-- CC-8's "cannot be created while any occurrence is unallocated" rule depends on statement
-- membership, which is clamped-cutoff-day date arithmetic (CC-1) owned by lib/engine/cards.ts.
-- Unlike the transactions/payrolls history locks (data-model.md marks those "DB trigger"
-- explicitly), data-model.md does not mark this row as DB-enforced, so it is checked only at
-- the server-action boundary (lib/actions/cards.ts's markStatementPaid calls
-- lib/engine/allocation.ts's canMarkStatementPaid before writing); the unique(card_id,
-- cutoff_on) constraint above is this table's only DB-level invariant.
