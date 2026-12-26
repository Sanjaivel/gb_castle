-- Validate check-in dates in Yelagiri time. Run in the Supabase SQL Editor.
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
