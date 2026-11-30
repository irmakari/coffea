-- A username is picked when the account is made, so friends can find a new
-- account straight away.
--
-- The sign-up form asks whether a name is free while it is typed, before
-- there is an account to ask as. The name then travels with the sign-up and
-- the trigger that makes the profile keeps it. If someone took it in the
-- meantime, the profile is made without one and the app asks again later,
-- as it does for older accounts.

create or replace function public.username_available(name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select name ~ '^[a-z0-9_]{3,20}$'
    and not exists (select 1 from public.profiles p where p.username = name);
$$;

revoke execute on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  picked text := lower(btrim(new.raw_user_meta_data ->> 'username'));
begin
  if picked !~ '^[a-z0-9_]{3,20}$' then
    picked := null;
  end if;

  begin
    insert into public.profiles (id, display_name, username)
    values (new.id, nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 60), ''), picked);
  exception when unique_violation then
    -- Taken between the check and the sign-up: the account still gets made.
    insert into public.profiles (id, display_name)
    values (new.id, nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 60), ''));
  end;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
