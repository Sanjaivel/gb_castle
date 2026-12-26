-- GB Castle reservation database
-- Run this once in Supabase Dashboard → SQL Editor.

create extension if not exists btree_gist with schema extensions;
set search_path = public, extensions;
grant usage on schema public to anon, authenticated;

create table if not exists public.villas (
  id smallint primary key,
  name text not null,
  has_ac boolean not null
);
create table if not exists public.floors (
  id smallint primary key,
  villa_id smallint not null references public.villas(id),
  name text not null,
  unique (villa_id, name)
);
create table if not exists public.rooms (
  id smallint primary key,
  floor_id smallint not null references public.floors(id),
  name text not null,
  nightly_price numeric(10, 2) check (nightly_price is null or nightly_price >= 0),
  unique (floor_id, name)
);
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  guest_name text not null check (length(btrim(guest_name)) > 0),
  guest_email text not null check (length(btrim(guest_email)) > 3),
  guest_phone text not null check (length(btrim(guest_phone)) > 0),
  guests integer not null check (guests > 0),
  check_in date not null,
  check_out date not null,
  total_amount numeric(10, 2),
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  created_at timestamptz not null default now(),
  check (check_out > check_in)
);

-- A calendar row is either one booked room or an owner block.
-- The exclusion constraint is the race-safe no-double-booking guarantee.
create table if not exists public.room_calendar (
  id uuid primary key default gen_random_uuid(),
  room_id smallint not null references public.rooms(id),
  check_in date not null,
  check_out date not null,
  stay daterange generated always as (daterange(check_in, check_out, '[)')) stored,
  booking_id uuid references public.bookings(id) on delete cascade,
  block_reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  check (check_out > check_in),
  check (
    (booking_id is not null and block_reason is null)
    or (booking_id is null and length(btrim(coalesce(block_reason, ''))) > 0)
  ),
  exclude using gist (room_id with =, stay with &&)
);

-- Add the owner's Supabase Auth user UUID here after creating their account.
create table if not exists public.owner_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

insert into public.villas (id, name, has_ac) values
  (1, 'Air conditioned villa', true), (2, 'Non AC villa', false)
on conflict (id) do update set name = excluded.name, has_ac = excluded.has_ac;
insert into public.floors (id, villa_id, name) values
  (1, 1, 'Ground floor'), (2, 1, 'Upper floor'),
  (3, 2, 'Ground floor'), (4, 2, 'Upper floor')
on conflict (id) do update set villa_id = excluded.villa_id, name = excluded.name;
insert into public.rooms (id, floor_id, name) values
  (1, 1, 'Room 1'), (2, 1, 'Room 2'), (3, 2, 'Room 1'), (4, 2, 'Room 2'),
  (5, 3, 'Room 1'), (6, 3, 'Room 2'), (7, 4, 'Room 1'), (8, 4, 'Room 2')
on conflict (id) do update set floor_id = excluded.floor_id, name = excluded.name;

alter table public.villas enable row level security;
alter table public.floors enable row level security;
alter table public.rooms enable row level security;
alter table public.bookings enable row level security;
alter table public.room_calendar enable row level security;
alter table public.owner_users enable row level security;

create or replace function public.is_property_owner()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.owner_users where user_id = auth.uid());
$$;

drop policy if exists "Owner reads inventory" on public.villas;
create policy "Owner reads inventory" on public.villas
  for select to authenticated using (public.is_property_owner());
drop policy if exists "Owner reads floors" on public.floors;
create policy "Owner reads floors" on public.floors
  for select to authenticated using (public.is_property_owner());
drop policy if exists "Owner reads rooms" on public.rooms;
create policy "Owner reads rooms" on public.rooms
  for select to authenticated using (public.is_property_owner());
drop policy if exists "Owner reads bookings" on public.bookings;
create policy "Owner reads bookings" on public.bookings
  for select to authenticated using (public.is_property_owner());
drop policy if exists "Owner reads calendar" on public.room_calendar;
create policy "Owner reads calendar" on public.room_calendar
  for select to authenticated using (public.is_property_owner());
drop policy if exists "Owner reads own authorization" on public.owner_users;
create policy "Owner reads own authorization" on public.owner_users
  for select to authenticated using (user_id = auth.uid());

revoke all on public.villas, public.floors, public.rooms, public.bookings,
  public.room_calendar, public.owner_users from anon, authenticated;
grant select on public.villas, public.floors, public.rooms,
  public.bookings, public.room_calendar, public.owner_users to authenticated;
-- Keep open staff dashboards current without exposing booking rows to guests.
do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array['bookings', 'room_calendar', 'rooms'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = table_name
      ) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
    end loop;
  end if;
end;
$$;



create or replace function public.get_floor_availability(p_check_in date, p_check_out date)
returns table (floor_id smallint, available boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_check_in is null or p_check_out is null or p_check_out <= p_check_in then
    raise exception 'Choose a valid check-in and check-out date.';
  end if;
  return query
  select f.id, not exists (
    select 1 from public.rooms r
    join public.room_calendar c on c.room_id = r.id
    where r.floor_id = f.id and c.stay && daterange(p_check_in, p_check_out, '[)')
  ) as available
  from public.floors f order by f.id;
end;
$$;

create or replace function public.create_reservation(
  p_guest_name text, p_guest_email text, p_guest_phone text, p_guests integer,
  p_check_in date, p_check_out date, p_floor_ids smallint[]
)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  new_booking_id uuid := gen_random_uuid();
  requested_count integer;
  found_count integer;
begin
  if length(btrim(coalesce(p_guest_name, ''))) = 0
    or length(btrim(coalesce(p_guest_email, ''))) < 4
    or length(btrim(coalesce(p_guest_phone, ''))) = 0
    or coalesce(p_guests, 0) < 1 then
    raise exception 'Enter your name, email, phone number, and guest count.';
  end if;
  if p_check_in is null or p_check_out is null or p_check_in < (now() at time zone 'Asia/Kolkata')::date or p_check_out <= p_check_in then
    raise exception 'Choose valid future stay dates.';
  end if;
  if coalesce(cardinality(p_floor_ids), 0) = 0 then raise exception 'Select at least one floor.'; end if;

  select count(distinct requested.floor_id), count(f.id)
  into requested_count, found_count
  from unnest(p_floor_ids) as requested(floor_id)
  left join public.floors f on f.id = requested.floor_id;
  if requested_count <> cardinality(p_floor_ids) or found_count <> cardinality(p_floor_ids) then
    raise exception 'The selected floors are invalid.';
  end if;

  begin
    insert into public.bookings (id, guest_name, guest_email, guest_phone, guests, check_in, check_out, status, total_amount)
    select new_booking_id, btrim(p_guest_name), btrim(p_guest_email), btrim(p_guest_phone),
      p_guests, p_check_in, p_check_out, 'confirmed',
      case when bool_and(r.nightly_price is not null)
        then sum(r.nightly_price) * (p_check_out - p_check_in) else null end
    from public.rooms r where r.floor_id = any(p_floor_ids);
    insert into public.room_calendar (room_id, check_in, check_out, booking_id)
    select r.id, p_check_in, p_check_out, new_booking_id
    from public.rooms r where r.floor_id = any(p_floor_ids);
  exception when exclusion_violation then
    raise exception 'One or more selected floors were just booked or blocked. Refresh availability and choose again.';
  end;
  return new_booking_id;
end;
$$;

create or replace function public.owner_set_room_price(p_room_id smallint, p_nightly_price numeric)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.is_property_owner() then
    raise exception 'Owner access required.' using errcode = '42501';
  end if;
  if p_nightly_price is null or p_nightly_price < 0 then
    raise exception 'Enter a valid room price.';
  end if;
  update public.rooms set nightly_price = p_nightly_price where id = p_room_id;
  if not found then raise exception 'Room not found.'; end if;
end;
$$;

create or replace function public.owner_cancel_booking(p_booking_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.is_property_owner() then
    raise exception 'Owner access required.' using errcode = '42501';
  end if;
  update public.bookings set status = 'cancelled'
  where id = p_booking_id and status = 'confirmed';
  if not found then raise exception 'Confirmed booking not found.'; end if;
  delete from public.room_calendar where booking_id = p_booking_id;
end;
$$;

create or replace function public.owner_block_rooms(
  p_room_ids smallint[], p_check_in date, p_check_out date, p_reason text
)
returns uuid[]
language plpgsql volatile security definer set search_path = ''
as $$
declare
  inserted_ids uuid[];
  requested_count integer;
  found_count integer;
begin
  if not public.is_property_owner() then
    raise exception 'Owner access required.' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_room_ids), 0) = 0 or p_check_in is null
    or p_check_out is null or p_check_out <= p_check_in
    or length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Choose rooms, valid dates, and a reason for the block.';
  end if;
  select count(distinct requested.room_id), count(r.id)
  into requested_count, found_count
  from unnest(p_room_ids) as requested(room_id)
  left join public.rooms r on r.id = requested.room_id;
  if requested_count <> cardinality(p_room_ids) or found_count <> cardinality(p_room_ids) then
    raise exception 'One or more selected rooms are invalid.';
  end if;
  begin
    with inserted as (
      insert into public.room_calendar (room_id, check_in, check_out, block_reason, created_by)
      select r.id, p_check_in, p_check_out, btrim(p_reason), auth.uid()
      from public.rooms r where r.id = any(p_room_ids) returning id
    ) select array_agg(id) into inserted_ids from inserted;
  exception when exclusion_violation then
    raise exception 'A selected room already has a booking or block during these dates.';
  end;
  return inserted_ids;
end;
$$;

create or replace function public.owner_clear_blocks(p_block_ids uuid[])
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare removed_count integer;
begin
  if not public.is_property_owner() then
    raise exception 'Owner access required.' using errcode = '42501';
  end if;
  delete from public.room_calendar
  where id = any(coalesce(p_block_ids, '{}'::uuid[])) and booking_id is null;
  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke execute on function public.is_property_owner() from public, anon;
grant execute on function public.is_property_owner() to authenticated;
revoke execute on function public.get_floor_availability(date, date) from public;
grant execute on function public.get_floor_availability(date, date) to anon, authenticated;
revoke execute on function public.create_reservation(text, text, text, integer, date, date, smallint[]) from public;
grant execute on function public.create_reservation(text, text, text, integer, date, date, smallint[]) to anon, authenticated;
revoke execute on function public.owner_block_rooms(smallint[], date, date, text) from public, anon;
grant execute on function public.owner_block_rooms(smallint[], date, date, text) to authenticated;
revoke execute on function public.owner_clear_blocks(uuid[]) from public, anon;
grant execute on function public.owner_clear_blocks(uuid[]) to authenticated;
revoke execute on function public.owner_set_room_price(smallint, numeric) from public, anon;
revoke execute on function public.owner_set_room_price(smallint, numeric) from authenticated;
revoke execute on function public.owner_cancel_booking(uuid) from public, anon;
grant execute on function public.owner_cancel_booking(uuid) to authenticated;

-- Public rates for the booking page. No guest, calendar or staff data.
begin;
create or replace function public.get_room_rates()
returns table (floor_id smallint, room_name text, nightly_price numeric)
language sql stable security definer set search_path = ''
as $$
  select r.floor_id, r.name, r.nightly_price
  from public.rooms r order by r.floor_id, r.id;
$$;
revoke all on function public.get_room_rates() from public;
grant execute on function public.get_room_rates() to anon, authenticated;

-- Roll back the entire reservation if the stored price differs from the quote.
create or replace function public.reserve_at_price(
  p_guest_name text, p_guest_email text, p_guest_phone text, p_guests integer,
  p_check_in date, p_check_out date, p_floor_ids smallint[], p_expected_total numeric
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  reservation_id uuid;
  actual_total numeric;
begin
  reservation_id := public.create_reservation(
    p_guest_name, p_guest_email, p_guest_phone, p_guests,
    p_check_in, p_check_out, p_floor_ids
  );
  select b.total_amount into strict actual_total from public.bookings b where b.id = reservation_id;
  if actual_total is distinct from p_expected_total then
    raise exception 'Booking price changed. Review your stay again.';
  end if;
  return reservation_id;
end;
$$;
revoke all on function public.reserve_at_price(text,text,text,integer,date,date,smallint[],numeric) from public;
grant execute on function public.reserve_at_price(text,text,text,integer,date,date,smallint[],numeric) to anon, authenticated;
commit;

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

