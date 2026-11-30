-- Favs: the coffees someone orders again and again, kept as a recipe with a
-- name of their own ("Irmak's Fav": an iced latte, medium, two shots,
-- lactose-free). One tap on the log fills the form in from one.
--
-- Friends may read someone's favs while that person shares their log, so
-- they know what to order for them. The café is left out for friends, as it
-- is in the log.

create table public.coffee_favs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 40),
  coffee_name text not null check (char_length(btrim(coffee_name)) between 1 and 80),
  coffee_type text check (char_length(coffee_type) <= 40),
  milk text check (char_length(milk) <= 40),
  size text check (size in ('small', 'medium', 'large')),
  shots smallint check (shots between 1 and 4),
  temperature text check (temperature in ('hot', 'iced')),
  venue text check (venue in ('cafe', 'home', 'takeaway')),
  cafe_name text check (char_length(cafe_name) <= 80),
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index coffee_favs_user_idx on public.coffee_favs (user_id, position, created_at);

create trigger coffee_favs_set_updated_at
  before update on public.coffee_favs
  for each row execute function public.set_updated_at();

-- A handful is plenty for a row on the log, and keeps the row quick.
create or replace function public.limit_coffee_favs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.coffee_favs where user_id = new.user_id) >= 12 then
    raise exception 'Too many favs' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.limit_coffee_favs() from public, anon, authenticated;

create trigger coffee_favs_limit
  before insert on public.coffee_favs
  for each row execute function public.limit_coffee_favs();

alter table public.coffee_favs enable row level security;

revoke all on public.coffee_favs from anon;
grant select, insert, update, delete on public.coffee_favs to authenticated;

create policy "Users read their own favs"
  on public.coffee_favs for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users add their own favs"
  on public.coffee_favs for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users update their own favs"
  on public.coffee_favs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users delete their own favs"
  on public.coffee_favs for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- A friend's favs, without the café, while they share their log.
-- ---------------------------------------------------------------------------

create or replace function public.friend_favs(friend uuid)
returns table (
  id uuid,
  title text,
  coffee_name text,
  coffee_type text,
  milk text,
  size text,
  shots smallint,
  temperature text,
  venue text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in';
  end if;
  if not public.are_friends(me, friend)
    or not exists (select 1 from public.profiles p where p.id = friend and p.share_logs) then
    return;
  end if;

  return query
    select f.id, f.title, f.coffee_name, f.coffee_type, f.milk, f.size, f.shots, f.temperature, f.venue
    from public.coffee_favs f
    where f.user_id = friend
    order by f.position, f.created_at;
end;
$$;

revoke execute on function public.friend_favs(uuid) from public, anon;
grant execute on function public.friend_favs(uuid) to authenticated;
