-- A coffee tapped on the map opens the way it does in the friends log: how
-- it was served, its rating and its note. The map's function now sends
-- those too. A function's columns cannot be changed in place, so it is
-- dropped and made again.

drop function if exists public.friends_map(integer);

create or replace function public.friends_map(page_size integer default 300)
returns table (
  id uuid,
  user_id uuid,
  username text,
  display_name text,
  avatar_path text,
  coffee_name text,
  coffee_type text,
  cafe_name text,
  sticker_path text,
  consumed_at timestamptz,
  latitude double precision,
  longitude double precision,
  place_district text,
  place_city text,
  place_country text,
  milk text,
  size text,
  shots smallint,
  temperature text,
  venue text,
  rating smallint,
  notes text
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
    with friends as (
      select case when f.requester_id = me then f.addressee_id else f.requester_id end as member
      from public.friendships f
      where f.status = 'accepted' and (f.requester_id = me or f.addressee_id = me)
    )
    select
      e.id,
      e.user_id,
      p.username,
      p.display_name,
      p.avatar_path,
      e.coffee_name,
      e.coffee_type,
      e.cafe_name,
      e.sticker_path,
      e.consumed_at,
      e.latitude,
      e.longitude,
      e.place_district,
      e.place_city,
      e.place_country,
      e.milk,
      e.size,
      e.shots,
      e.temperature,
      e.venue,
      e.rating,
      e.notes
    from public.coffee_entries e
    join friends fr on fr.member = e.user_id
    join public.profiles p on p.id = e.user_id
    where p.share_logs
      and e.show_on_map
      and e.latitude is not null
      and e.consumed_at <= now()
    order by e.consumed_at desc, e.id desc
    limit least(greatest(coalesce(page_size, 300), 1), 1000);
end;
$$;

revoke execute on function public.friends_map(integer) from public, anon;
grant execute on function public.friends_map(integer) to authenticated;
