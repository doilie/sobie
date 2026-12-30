-- T020: core schema for Sobie v1 (data-model.md).
-- RLS, current_household(), and the history-lock trigger are added in later migrations (T021, T022).
--
-- Notes on choices data-model.md leaves open:
--  * transactions.occurred_at is a calendar `date` (constitution VII: calendar dates keep the date
--    the user set), not a timestamptz; the history-lock trigger compares it against the current date.
--  * transactions.kind has no enumerated value set in data-model.md, so it is left as free text here
--    rather than guessing a CHECK list that a later task might contradict.
--  * DB column names match data-model.md's key-columns list literally (e.g. transactions.amount);
--    the engine layer's `amountMinor` (contracts/engine-api.md) is a translation done at the
--    server-action boundary, not a DB column name.
--  * currencies/settings rows for a new household are created by T023's first-sign-in trigger, not here.

create table households (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users (id) on delete cascade,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_user_id)
);

create table profiles (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null,
  time_zone text not null default 'Asia/Manila',
  created_at timestamptz not null default now(),
  unique (user_id)
);
create index profiles_household_id_idx on profiles (household_id);

create table currencies (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  code text not null,
  symbol text not null,
  rate_to_base_micro bigint not null check (rate_to_base_micro > 0),
  decimals smallint not null check (decimals between 0 and 3),
  created_at timestamptz not null default now(),
  unique (household_id, code)
);
create index currencies_household_id_idx on currencies (household_id);

create table banks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
create index banks_household_id_idx on banks (household_id);

create table accounts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  bank_id uuid not null references banks (id) on delete restrict,
  name text not null,
  currency text not null,
  liquidity text not null check (liquidity in ('liquid', 'long_term', 'invested')),
  created_at timestamptz not null default now(),
  foreign key (household_id, currency) references currencies (household_id, code)
);
create index accounts_household_id_idx on accounts (household_id);

create table envelope_groups (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  name text not null,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create index envelope_groups_household_id_idx on envelope_groups (household_id);

create table envelopes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  group_id uuid references envelope_groups (id) on delete set null,
  name text not null,
  kind text not null check (kind in ('spendable', 'fund', 'cc_payment', 'card_budget')),
  starts_on date,
  rolls_into_envelope_id uuid references envelopes (id) on delete set null,
  rolls_into_account_id uuid references accounts (id) on delete set null,
  created_at timestamptz not null default now(),
  check (rolls_into_envelope_id is null or rolls_into_envelope_id <> id)
);
create index envelopes_household_id_idx on envelopes (household_id);

create table categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  name text not null,
  icon text,
  created_at timestamptz not null default now()
);
create index categories_household_id_idx on categories (household_id);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  occurred_at date not null,
  envelope_id uuid not null references envelopes (id) on delete restrict,
  account_id uuid not null references accounts (id) on delete restrict,
  amount bigint not null check (amount <> 0),
  currency text not null,
  kind text not null,
  description text not null,
  category_id uuid references categories (id) on delete set null,
  link_id uuid,
  created_at timestamptz not null default now(),
  check (occurred_at <= current_date),
  foreign key (household_id, currency) references currencies (household_id, code)
);
create index transactions_household_id_idx on transactions (household_id);
create index transactions_envelope_id_idx on transactions (envelope_id);
create index transactions_account_id_idx on transactions (account_id);

create table settings (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  low_daily_threshold bigint not null,
  streak_target integer not null,
  created_at timestamptz not null default now(),
  unique (household_id)
);
