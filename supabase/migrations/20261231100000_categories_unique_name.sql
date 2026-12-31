-- T088: createCategory (UX-2) looks up an existing category by name before inserting a new
-- one, but that check-then-insert has a race under concurrent requests - a unique index on the
-- normalised name is the actual guarantee; the Zod/application-level check is just the friendly
-- "return the existing one" path.
create unique index categories_household_id_name_key
  on categories (household_id, lower(trim(name)));
