-- Fix: the hosted project denied "permission denied for table profiles" (42501) even though RLS
-- policies on it are correct, because `authenticated` was never explicitly GRANTed privileges on
-- any table here. Local dev's `db reset` auto-grants every public table, which masked this gap;
-- the hosted project's own auto-expose step evidently didn't cover every table the same way.
-- Grants below mirror exactly what each table's own RLS policy already permits (20261230064848).

grant select, update on households to authenticated;
grant select, update on profiles to authenticated;
grant select, insert, update, delete on currencies to authenticated;
grant select, insert, update, delete on banks to authenticated;
grant select, insert, update, delete on accounts to authenticated;
grant select, insert, update, delete on envelope_groups to authenticated;
grant select, insert, update, delete on envelopes to authenticated;
grant select, insert, update, delete on transactions to authenticated;
grant select, insert, update, delete on categories to authenticated;
grant select, insert, update, delete on settings to authenticated;
