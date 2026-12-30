-- T023: first sign-in creates the household and profile (AC-1).
-- security definer because this fires as GoTrue's own role inserting into auth.users, which
-- isn't granted INSERT on these RLS-protected public tables; it runs as the table-owning
-- migration role instead, same reasoning as current_household().

create function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_household_id uuid;
begin
  insert into households (owner_user_id) values (new.id) returning id into new_household_id;
  insert into profiles (household_id, user_id, display_name)
    values (new_household_id, new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.email));
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function handle_new_user();
