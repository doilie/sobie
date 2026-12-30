-- T042 [US2]: Spend's per-day allowance (SP-1, SP-3) needs real payroll dates to build spending
-- periods. data-model.md documents the full `payrolls` row (pay_date, moved_at,
-- leftover_envelope_id) for T050's budget lock trigger, but that task's budget_sections/
-- budget_items/transfers tables aren't needed yet - only this table, created early so Spend
-- doesn't have to fake periods and T050 can build straight on top of it.

create table payrolls (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  pay_date date not null,
  moved_at timestamptz,
  leftover_envelope_id uuid references envelopes (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (household_id, pay_date)
);
create index payrolls_household_id_idx on payrolls (household_id);

alter table payrolls enable row level security;
create policy payrolls_all on payrolls for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

-- 20261230130812 found the hosted project doesn't auto-grant new tables the way local `db
-- reset` does, so grant explicitly rather than relying on that.
grant select, insert, update, delete on payrolls to authenticated;
