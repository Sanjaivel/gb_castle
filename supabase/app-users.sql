-- Run once in the Supabase SQL Editor after schema.sql and the first owner account.
-- When there are multiple existing members, set owner_id below to the owner's
-- Supabase Auth UUID before running. A sole existing member is the initial owner.
begin;

alter table public.owner_users
  add column if not exists can_manage_users boolean not null default false;

do $setup$
declare
  owner_id uuid := null;
begin
  if not exists (select 1 from public.owner_users where can_manage_users) then
    if owner_id is null and (select count(*) from public.owner_users) = 1 then
      select user_id into owner_id from public.owner_users;
    end if;
    update public.owner_users set can_manage_users = true where user_id = owner_id;
    if not found then
      raise exception 'Set owner_id at the top of app-users.sql to an existing owner_users UUID and run again.';
    end if;
  end if;
end;
$setup$;

create table if not exists public.staff_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now()
);
alter table public.staff_invites enable row level security;
revoke all on public.staff_invites from public, anon, authenticated;
revoke insert, update, delete, truncate on public.owner_users from public, anon, authenticated;

-- Claim only an owner-approved invitation matching the caller's verified Auth email.
-- Existing staff retain their UUID-based membership and the original RLS policies.
create or replace function public.app_access()
returns text language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  manager boolean;
begin
  select can_manage_users into manager from public.owner_users where user_id = caller;
  if found then
    return case when manager then 'owner' else 'staff' end;
  end if;

  delete from public.staff_invites i using auth.users u
  where u.id = caller and u.email_confirmed_at is not null
    and i.email = lower(u.email) and i.created_at > now() - interval '7 days';
  if found then
    insert into public.owner_users(user_id) values (caller) on conflict do nothing;
    return 'staff';
  end if;
  return 'denied';
end;
$$;

create or replace function public.list_app_users()
returns table (id uuid, email text, role text, state text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.owner_users where user_id = auth.uid() and can_manage_users) then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  return query
    select m.user_id, u.email::text, case when m.can_manage_users then 'owner' else 'staff' end, 'active'::text
    from public.owner_users m join auth.users u on u.id = m.user_id
    union all
    select i.id, i.email, 'staff'::text,
      case when i.created_at > now() - interval '7 days' then 'pending' else 'expired' end
    from public.staff_invites i
    order by 3, 4, 2;
end;
$$;

create or replace function public.add_app_staff(p_email text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  address text := lower(btrim(p_email));
begin
  if not exists (select 1 from public.owner_users where user_id = auth.uid() and can_manage_users) then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  if address is null or length(address) > 254 or address !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'Invalid email' using errcode = '22023';
  end if;
  if exists (select 1 from public.owner_users m join auth.users u on u.id = m.user_id where lower(u.email) = address) then
    raise exception 'Already a member' using errcode = '23505';
  end if;
  insert into public.staff_invites as i(email) values (address)
  on conflict (email) do update set created_at = now()
  where i.created_at <= now() - interval '7 days';
  if not found then raise exception 'Already approved' using errcode = '23505'; end if;
end;
$$;

create or replace function public.remove_app_staff(p_id uuid, p_pending boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.owner_users where user_id = auth.uid() and can_manage_users) then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  if p_pending then
    delete from public.staff_invites where id = p_id;
  else
    delete from public.owner_users
      where user_id = p_id and user_id <> auth.uid() and not can_manage_users;
  end if;
  if not found then raise exception 'Access changed or protected. Refresh the list.'; end if;
end;
$$;

revoke all on function public.app_access(), public.list_app_users(),
  public.add_app_staff(text), public.remove_app_staff(uuid,boolean) from public, anon, authenticated;
grant execute on function public.app_access(), public.list_app_users(),
  public.add_app_staff(text), public.remove_app_staff(uuid,boolean) to authenticated;
commit;
