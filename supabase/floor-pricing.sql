-- One staff edit sets the full floor rate atomically. Existing reservations and
-- previously saved totals remain intact. Both rooms still support separate blocks.
begin;
create or replace function public.get_floor_rates()
returns table (floor_id smallint, nightly_price numeric)
language sql stable security definer set search_path = ''
as $$
  select f.id, case when count(r.id) = 2 and count(r.nightly_price) = 2
    then sum(r.nightly_price) end
  from public.floors f left join public.rooms r on r.floor_id = f.id
  group by f.id order by f.id;
$$;
revoke all on function public.get_floor_rates() from public;
grant execute on function public.get_floor_rates() to anon, authenticated;

create or replace function public.owner_set_floor_price(p_floor_id smallint, p_nightly_price numeric)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  room_ids smallint[];
  first_share numeric;
  changed integer;
begin
  if not public.is_property_owner() then
    raise exception 'Owner access required.' using errcode = '42501';
  end if;
  if p_nightly_price is null or p_nightly_price < 0 or p_nightly_price > 99999999.99
    or p_nightly_price <> round(p_nightly_price, 2) then
    raise exception 'Invalid nightly floor price.';
  end if;
  select array_agg(r.id order by r.id) into room_ids
    from public.rooms r where r.floor_id = p_floor_id;
  if coalesce(cardinality(room_ids), 0) <> 2 then
    raise exception 'A floor must contain exactly two rooms.';
  end if;
  -- The reservation function sums room amounts. Keep any odd paisa in the second share.
  first_share := trunc(p_nightly_price / 2, 2);
  update public.rooms set nightly_price = case when id = room_ids[1]
    then first_share else p_nightly_price - first_share end
    where floor_id = p_floor_id and id = any(room_ids);
  get diagnostics changed = row_count;
  if changed <> 2 then
    raise exception 'The floor inventory changed. Refresh and try again.';
  end if;
end;
$$;
revoke all on function public.owner_set_floor_price(smallint,numeric) from public, anon;
grant execute on function public.owner_set_floor_price(smallint,numeric) to authenticated;
revoke execute on function public.owner_set_room_price(smallint,numeric) from public, anon, authenticated;
commit;
