-- Reactions on a friend's coffee in the log: one of a few, one per person
-- per coffee, and changed or taken back with another tap. They take the
-- place cheers had; the cheers table stays for older builds.
--
-- Reached only through the functions below, which check that the coffee is
-- the user's own or a friend's that the friend shares.

create table public.coffee_reactions (
  entry_id uuid not null references public.coffee_entries (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('yum', 'want', 'same', 'fire')),
  created_at timestamptz not null default now(),
  primary key (entry_id, user_id)
);

create index coffee_reactions_user_idx on public.coffee_reactions (user_id);

alter table public.coffee_reactions enable row level security;
revoke all on public.coffee_reactions from anon, authenticated;

-- Whether the user may see this coffee in the log: their own, or a friend's
-- while that friend shares their log.
create or replace function public.can_see_coffee(me uuid, entry uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.coffee_entries e
    join public.profiles p on p.id = e.user_id
    where e.id = entry
      and (e.user_id = me or (p.share_logs and public.are_friends(me, e.user_id)))
  );
$$;

revoke execute on function public.can_see_coffee(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reacts to a friend's coffee, changes the reaction, or with no kind or the
-- same kind again takes it back. Resolves to the reaction left, or null.
-- ---------------------------------------------------------------------------

create or replace function public.react_to_coffee(entry uuid, reaction text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  owner uuid;
  previous text;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;

  select e.user_id into owner from public.coffee_entries e where e.id = entry;
  if owner is null or owner = me or not public.can_see_coffee(me, entry) then
    raise exception 'Coffee not found' using errcode = 'P0002';
  end if;

  select r.kind into previous from public.coffee_reactions r where r.entry_id = entry and r.user_id = me;
  if reaction is null or reaction = previous then
    delete from public.coffee_reactions where entry_id = entry and user_id = me;
    return null;
  end if;

  insert into public.coffee_reactions (entry_id, user_id, kind)
  values (entry, me, reaction)
  on conflict (entry_id, user_id) do update set kind = excluded.kind, created_at = now();
  return reaction;
end;
$$;

-- ---------------------------------------------------------------------------
-- The reactions on the coffees asked for, with who left them, for those the
-- user may see. Newest first.
-- ---------------------------------------------------------------------------

create or replace function public.coffee_reactions_for(entries uuid[])
returns table (
  entry_id uuid,
  user_id uuid,
  username text,
  display_name text,
  kind text,
  created_at timestamptz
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

  return query
    select r.entry_id, r.user_id, p.username, p.display_name, r.kind, r.created_at
    from public.coffee_reactions r
    join public.profiles p on p.id = r.user_id
    where r.entry_id = any (entries[1:200])
      and public.can_see_coffee(me, r.entry_id)
      -- Someone the user has blocked, or who blocked them, is not shown.
      and (r.user_id = me or public.are_friends(me, r.user_id))
    order by r.created_at desc;
end;
$$;

revoke execute on function
  public.react_to_coffee(uuid, text),
  public.coffee_reactions_for(uuid[])
from public, anon;
grant execute on function
  public.react_to_coffee(uuid, text),
  public.coffee_reactions_for(uuid[])
to authenticated;
