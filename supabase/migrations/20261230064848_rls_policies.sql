-- T021: current_household() and row-level security (constitution VIII).
--
-- current_household() is `security definer` so it can read `profiles` to find the caller's
-- household even though `profiles` itself is RLS-protected: it runs as the function owner
-- (the migration role, which owns every table here and so bypasses their RLS) rather than as
-- the calling `authenticated` role. Every policy below then filters on it.
--
-- "household_id is immutable after insert, no cross-household re-parenting" (data-model.md,
-- "all tables" row) is enforced by each UPDATE policy's WITH CHECK: in v1 a caller has exactly
-- one household, so current_household() is a fixed value and WITH CHECK already refuses any
-- update that would change household_id away from it. data-model.md marks this rule "(RLS, not
-- just a check constraint)", so no separate trigger is added here.

create function current_household()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select household_id from profiles where user_id = auth.uid()
$$;

alter table households enable row level security;
alter table profiles enable row level security;
alter table currencies enable row level security;
alter table banks enable row level security;
alter table accounts enable row level security;
alter table envelope_groups enable row level security;
alter table envelopes enable row level security;
alter table transactions enable row level security;
alter table categories enable row level security;
alter table settings enable row level security;

create policy household_select on households for select
  to authenticated using (id = current_household());
create policy household_update on households for update
  to authenticated using (id = current_household()) with check (id = current_household());

create policy profiles_select on profiles for select
  to authenticated using (household_id = current_household());
create policy profiles_update on profiles for update
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

create policy currencies_all on currencies for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

create policy banks_all on banks for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

create policy accounts_all on accounts for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

create policy envelope_groups_all on envelope_groups for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

create policy envelopes_all on envelopes for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

create policy transactions_all on transactions for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

create policy categories_all on categories for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());

create policy settings_all on settings for all
  to authenticated using (household_id = current_household()) with check (household_id = current_household());
