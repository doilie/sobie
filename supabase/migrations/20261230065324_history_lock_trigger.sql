-- T022: history locks after one month (constitution III).
-- Fires for every role, including the table owner - triggers are not part of RLS, so this
-- cannot be bypassed the way RLS is bypassed for the admin/migration connection.

create function refuse_history_edit()
returns trigger
language plpgsql
as $$
begin
  if old.occurred_at < (current_date - interval '1 month')::date then
    raise exception 'transactions more than one month old are locked (constitution III)';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger transactions_history_lock
before update or delete on transactions
for each row execute function refuse_history_edit();
