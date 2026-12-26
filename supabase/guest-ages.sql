-- Run after schema.sql. Existing bookings keep their original guest total.
begin;
alter table public.bookings add column if not exists child_ages smallint[];
alter table public.bookings add column if not exists extras text[] not null default '{}';
alter table public.bookings add column if not exists adults integer
  generated always as (guests - cardinality(child_ages)) stored;

create or replace function public.reserve_with_guests(
  p_guest_name text, p_guest_email text, p_guest_phone text, p_adults integer,
  p_child_ages smallint[], p_check_in date, p_check_out date,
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
  if coalesce(p_adults, 0) < 1 or p_child_ages is null
    or cardinality(p_child_ages) > 100 or array_ndims(p_child_ages) > 1
    or exists (select 1 from unnest(p_child_ages) as a(age) where age is null or age not between 0 and 17)
  then
    raise exception 'Invalid guest counts or ages';
  end if;
  reservation_id := public.reserve_at_price(
    p_guest_name, p_guest_email, p_guest_phone, p_adults + cardinality(p_child_ages),
    p_check_in, p_check_out, p_floor_ids, p_expected_total
  );
  update public.bookings set child_ages = p_child_ages, extras = p_extras where id = reservation_id;
  return reservation_id;
end;
$$;
revoke all on function public.reserve_with_guests(text,text,text,integer,smallint[],date,date,smallint[],numeric,text[]) from public;
grant execute on function public.reserve_with_guests(text,text,text,integer,smallint[],date,date,smallint[],numeric,text[]) to anon, authenticated;
notify pgrst, 'reload schema';
commit;

