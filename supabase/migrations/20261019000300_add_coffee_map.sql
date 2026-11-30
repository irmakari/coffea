-- Where a coffee was had, for the coffee map. The phone fills it in from
-- where it is when the coffee is logged, and the user can move the pin.
-- A coffee had at home keeps its pin, but the app never shows it on friends'
-- maps.
--
-- Friends see a coffee on their map only when its owner said so for that
-- coffee and shares their log. They see its place, café and sticker, never
-- the photo or price.

alter table public.coffee_entries
  add column latitude double precision,
  add column longitude double precision,
  -- The neighbourhood, city and country the place lies in, as the phone
  -- named them. Used for the passport and as a label beside the pin.
  add column place_district text,
  add column place_city text,
  add column place_country text,
  add column show_on_map boolean not null default false,
  add constraint coffee_entries_place_check check (
    (latitude is null and longitude is null)
    or (latitude between -90 and 90 and longitude between -180 and 180)
  ),
  add constraint coffee_entries_place_text_check check (
    char_length(place_district) <= 120
    and char_length(place_city) <= 120
    and char_length(place_country) <= 120
  );

-- For the friends' map below.
create index coffee_entries_map_idx
  on public.coffee_entries (user_id, consumed_at desc)
  where show_on_map and latitude is not null;

-- Stickers need no new policy: `can_see_friend_sticker` already lets friends
-- read the sticker of any coffee of someone who shares their log.

-- ---------------------------------------------------------------------------
-- Friends' coffees on the map, newest first.
-- ---------------------------------------------------------------------------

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
  place_country text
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
      e.place_country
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
