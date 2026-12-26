-- Run once in the Supabase SQL editor after schema.sql.
create extension if not exists pg_net with schema extensions;

create table if not exists public.booking_devices (
  token text primary key,
  user_id uuid not null references public.owner_users(user_id) on delete cascade,
  session_id uuid not null unique
);
alter table public.booking_devices enable row level security;
revoke all on public.booking_devices from public, anon, authenticated;

create or replace function public.register_booking_device(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  sid uuid := (auth.jwt()->>'session_id')::uuid;
begin
  if not exists (
    select 1 from auth.sessions s join public.owner_users o on o.user_id=s.user_id
    where s.id=sid and s.user_id=auth.uid()
  ) then
    raise exception 'Active staff session required';
  end if;
  if p_token is null or length(p_token)>256 or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$' then
    raise exception 'Invalid device token';
  end if;
  delete from public.booking_devices where session_id=sid and token<>p_token;
  insert into public.booking_devices(token,user_id,session_id) values(p_token,auth.uid(),sid)
    on conflict(token) do update set user_id=excluded.user_id, session_id=excluded.session_id;
end;
$$;
revoke all on function public.register_booking_device(text) from public, anon;
grant execute on function public.register_booking_device(text) to authenticated;

create or replace function public.notify_booking_devices()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  device record;
begin
  for device in
    select d.token from public.booking_devices d
    join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id
    where s.not_after is null or s.not_after>now()
  loop
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      headers := '{"Content-Type":"application/json","Accept":"application/json"}'::jsonb,
      body := jsonb_build_object(
        'to',device.token,'title','GB Castle','body','New booking confirmed. Tap to view bookings.',
        'sound','default','channelId','bookings','priority','high',
        'data',jsonb_build_object('type','booking')
      )
    );
  end loop;
  return new;
exception when others then
  raise warning 'Could not queue booking alerts (%)', SQLSTATE;
  return new;
end;
$$;
revoke all on function public.notify_booking_devices() from public, anon, authenticated;
drop trigger if exists booking_confirmed_push on public.bookings;
create trigger booking_confirmed_push after insert on public.bookings
  for each row when (new.status='confirmed') execute function public.notify_booking_devices();
