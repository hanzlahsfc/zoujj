-- Zoujj · Milestone 01-A: security suite — email 2FA flag, recovery email, recovery codes

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

alter table public.profiles
  add column email_2fa boolean not null default false,
  add column recovery_email text;

create table public.recovery_codes (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index recovery_codes_user_idx on public.recovery_codes(user_id) where used_at is null;

alter table public.recovery_codes enable row level security;
create policy "recovery codes: own read" on public.recovery_codes for select using (auth.uid() = user_id);

create or replace function public.store_recovery_codes(p_codes text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from public.recovery_codes where user_id = auth.uid();
  insert into public.recovery_codes (user_id, code_hash)
  select auth.uid(),
         encode(extensions.digest(upper(regexp_replace(c, '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex')
  from unnest(p_codes) as c;
end $$;

create or replace function public.redeem_recovery_code(p_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_norm text;
begin
  if auth.uid() is null then
    return false;
  end if;
  v_norm := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  update public.recovery_codes
     set used_at = now()
   where user_id = auth.uid()
     and used_at is null
     and code_hash = encode(extensions.digest(v_norm, 'sha256'), 'hex');
  return found;
end $$;

revoke execute on function public.store_recovery_codes(text[]) from public, anon;
revoke execute on function public.redeem_recovery_code(text) from public, anon;
grant execute on function public.store_recovery_codes(text[]) to authenticated;
grant execute on function public.redeem_recovery_code(text) to authenticated;
