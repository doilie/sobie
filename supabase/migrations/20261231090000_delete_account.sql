-- T073: AC-5's 30-day grace period (research.md §9).
--
-- households.deleted_at is set by deleteAccount (soft-hide, immediate) and cleared by
-- cancelDelete / the sign-in restore check in app/auth/callback/route.ts (sign-in within 30
-- days restores access). purge_deleted_households() hard-deletes anything still
-- soft-deleted past the grace period; every child table already cascades off households via
-- "on delete cascade" (T020), so one delete here removes the whole household's data.
create function purge_deleted_households()
returns void
language sql
security definer
set search_path = public
as $$
  delete from households where deleted_at < now() - interval '30 days';
$$;

-- research.md's documented decision is pg_cron where available, falling back to a scheduled
-- Edge Function otherwise. This has only been exercised against the local Supabase CLI's
-- Postgres image (confirmed pg_cron is present there) - whether it's actually enabled on the
-- hosted sobie-dev/sobie-prod plan tier is unconfirmed, so this migration should not be pushed
-- to either until that's checked; if pg_cron isn't available there, the Edge Function fallback
-- needs to be built instead.
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'purge-deleted-households',
  '0 3 * * *',
  $$select purge_deleted_households()$$
);

-- Mirrors handle_new_user()'s own insert pair (T023), but callable on demand rather than only
-- from the auth.users insert trigger - needed for a returning user whose household has already
-- been hard-purged (AC-5's "after day 30 they start fresh"), since Supabase doesn't re-insert
-- into auth.users on a later sign-in, so the trigger never fires again for them.
create function ensure_household()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_household_id uuid;
  new_household_id uuid;
begin
  select household_id into existing_household_id from profiles where user_id = auth.uid();
  if existing_household_id is not null then
    return existing_household_id;
  end if;

  insert into households (owner_user_id) values (auth.uid())
    returning id into new_household_id;
  insert into profiles (household_id, user_id, display_name)
    select
      new_household_id,
      auth.uid(),
      coalesce(raw_user_meta_data ->> 'full_name', email)
    from auth.users
    where id = auth.uid();
  return new_household_id;
end;
$$;

-- 20261230130812's own comment found that hosted Supabase doesn't auto-grant the way local dev
-- does; this is the same defensive grant for a function exposed as a client-callable RPC (the
-- cron job that calls purge_deleted_households() runs as postgres, so it needs no such grant).
grant execute on function ensure_household() to authenticated;
