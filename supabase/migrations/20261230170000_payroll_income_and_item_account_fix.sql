-- T051 [US3]: two corrections to T050's payroll budget schema, found while building
-- lib/engine/payroll.ts's planMoveToActual.
--
-- 1. data-model.md's "exactly one of target_envelope_id/account_id set per target_kind" turned
--    out to mean something narrower than T050 built: the owner's prototype shows every budget
--    item carrying its own destination account regardless of kind. Corrected: envelope/spendable
--    items need BOTH target_envelope_id and account_id; card_bill items need only account_id
--    (no specific envelope - PB-6's shared pool).
-- 2. spec.md says a payroll has "a date and income lines", but data-model.md's table list never
--    gave income lines a table at all. Without one, moveToActual (which only takes
--    {payrollId, leftoverEnvelopeId} per contracts/server-actions.md) would have no way to read
--    a payroll's income back out of the database.

alter table budget_items drop constraint budget_items_check;
alter table budget_items add constraint budget_items_check check (
  (target_kind = 'card_bill' and account_id is not null and target_envelope_id is null)
  or
  (target_kind in ('envelope', 'spendable') and target_envelope_id is not null and account_id is not null)
);

create table payroll_income (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  payroll_id uuid not null references payrolls (id) on delete cascade,
  name text not null,
  amount bigint not null check (amount > 0),
  account_id uuid not null references accounts (id) on delete restrict,
  created_at timestamptz not null default now()
);
create index payroll_income_payroll_id_idx on payroll_income (payroll_id);

alter table payroll_income enable row level security;
create policy payroll_income_all on payroll_income for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

grant select, insert, update, delete on payroll_income to authenticated;

-- Same PB-4/constitution VI protection as budget_items - editing income after moving to actual
-- would make the already-recorded leftover and fills inconsistent.
create function refuse_moved_payroll_income_edit()
returns trigger
language plpgsql
as $$
declare
  v_moved_at timestamptz;
begin
  select moved_at into v_moved_at from payrolls where id = old.payroll_id;
  if v_moved_at is not null then
    raise exception 'payroll income is locked once the payroll is moved to actual (constitution VI, PB-4)';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger payroll_income_lock
before update or delete on payroll_income
for each row execute function refuse_moved_payroll_income_edit();
