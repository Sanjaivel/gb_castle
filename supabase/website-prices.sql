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
