-- T050 [US3]: payroll budgeting (PB-1..PB-6). `payrolls` itself already exists (T042, pulled
-- forward for Spend's spending periods) with exactly the pay_date/moved_at/leftover_envelope_id
-- columns data-model.md documents for it - this migration adds the rest: sections and items
-- under a payroll, the post-move-to-actual transfers checklist, and the trigger that locks a
-- payroll's items once it's moved (PB-4, constitution VI).

create table budget_sections (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  payroll_id uuid not null references payrolls (id) on delete cascade,
  name text not null,
  sort integer not null default 0,
  -- Matches the prototype's fixed section-color palette (project/Main.dc.html's bcats).
  color text not null check (
    color in ('Green', 'Indigo', 'Rust', 'Teal', 'Plum', 'Gold', 'Forest', 'Berry')
  ),
  created_at timestamptz not null default now()
);
create index budget_sections_payroll_id_idx on budget_sections (payroll_id);

create table budget_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  section_id uuid not null references budget_sections (id) on delete cascade,
  name text not null,
  amount bigint not null check (amount >= 0),
  target_kind text not null check (target_kind in ('envelope', 'card_bill', 'spendable')),
  target_envelope_id uuid references envelopes (id) on delete restrict,
  account_id uuid references accounts (id) on delete restrict,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  -- PB-6: card_bill items fund the shared card budget by account, not a specific envelope;
  -- envelope/spendable items fund one specific envelope instead.
  check (
    (target_kind = 'card_bill' and account_id is not null and target_envelope_id is null)
    or
    (target_kind in ('envelope', 'spendable') and target_envelope_id is not null and account_id is null)
  )
);
create index budget_items_section_id_idx on budget_items (section_id);

create table transfers (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  payroll_id uuid not null references payrolls (id) on delete cascade,
  from_account_id uuid not null references accounts (id) on delete restrict,
  to_account_id uuid not null references accounts (id) on delete restrict,
  amount bigint not null check (amount > 0),
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index transfers_payroll_id_idx on transfers (payroll_id);

alter table budget_sections enable row level security;
create policy budget_sections_all on budget_sections for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

alter table budget_items enable row level security;
create policy budget_items_all on budget_items for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

alter table transfers enable row level security;
create policy transfers_all on transfers for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

grant select, insert, update, delete on budget_sections to authenticated;
grant select, insert, update, delete on budget_items to authenticated;
grant select, insert, update, delete on transfers to authenticated;

-- PB-4, constitution VI: once a payroll is moved to actual, its budget items cannot change.
-- Fires for every role, including the table owner, same reasoning as the history-lock trigger.
create function refuse_moved_payroll_item_edit()
returns trigger
language plpgsql
as $$
declare
  v_moved_at timestamptz;
begin
  select p.moved_at into v_moved_at
  from budget_sections s
  join payrolls p on p.id = s.payroll_id
  where s.id = old.section_id;

  if v_moved_at is not null then
    raise exception 'budget items are locked once their payroll is moved to actual (constitution VI, PB-4)';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger budget_items_lock
before update or delete on budget_items
for each row execute function refuse_moved_payroll_item_edit();
