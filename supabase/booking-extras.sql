-- Run after schema.sql. Existing bookings keep their original guest total.
begin;
alter table public.bookings add column if not exists extras text[] not null default '{}';

create or replace function public.reserve_with_extras(
  p_guest_name text, p_guest_email text, p_guest_phone text, p_guests integer, p_check_in date, p_check_out date,
  p_floor_ids smallint[], p_expected_total numeric, p_extras text[]
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  reservation_id uuid;
begin
  if p_extras is null or cardinality(p_extras) > 4
    or array_ndims(p_extras) > 1
    or not (p_extras <@ array['Campfire','Alcohol','Indoor games','Outdoor games'])
    or cardinality(p_extras) <> (select count(distinct item) from unnest(p_extras) as t(item))
  then
    raise exception 'Invalid additional features';
  end if;
  reservation_id := public.reserve_at_price(
    p_guest_name, p_guest_email, p_guest_phone, p_guests,
    p_check_in, p_check_out, p_floor_ids, p_expected_total
  );
  update public.bookings set extras = p_extras where id = reservation_id;
  return reservation_id;
end;
$$;
revoke all on function public.reserve_with_extras(text,text,text,integer,date,date,smallint[],numeric,text[]) from public;
grant execute on function public.reserve_with_extras(text,text,text,integer,date,date,smallint[],numeric,text[]) to anon, authenticated;
notify pgrst, 'reload schema';
commit;

