-- T044 [US2]: rollover (SP-3, SP-4) needs to know whether a given spending period has already
-- been rolled over, so "Roll over" doesn't re-offer (and double-apply) a period that's done.
-- Periods themselves aren't stored (lib/engine/periods.ts derives them from payrolls), so a
-- period's own identity here is just its end date, unique per household.

create table rollovers (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  period_end date not null,
  done_at timestamptz not null default now(),
  unique (household_id, period_end)
);
create index rollovers_household_id_idx on rollovers (household_id);

alter table rollovers enable row level security;
create policy rollovers_all on rollovers for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

grant select, insert, update, delete on rollovers to authenticated;
