begin;
alter table public.website_registrations
  add column login_started_at timestamptz,
  add column last_login_started_at timestamptz,
  add column login_attempts integer not null default 0 check (login_attempts >= 0),
  add column home_clicked_at timestamptz,
  add column account_user_id uuid references auth.users(id) on delete set null,
  add column account_created_at timestamptz,
  add column email_verified_at timestamptz,
  add column authenticated_at timestamptz,
  add column claimed_at timestamptz;

create index website_registrations_progress on public.website_registrations(created_at desc);

create function public.record_website_registration_event(registration_id bigint, event_name text, member_id uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if event_name = 'login_started' then
    update public.website_registrations
      set login_started_at = coalesce(login_started_at, now()),
          last_login_started_at = now(),
          login_attempts = login_attempts + 1
      where submission_id = registration_id and claimed_by is null;
  elsif event_name = 'home_clicked' then
    update public.website_registrations
      set home_clicked_at = now()
      where submission_id = registration_id and claimed_by is null;
  elsif event_name = 'authenticated' and member_id is not null then
    update public.website_registrations r
      set authenticated_at = coalesce(r.authenticated_at, now()),
          account_user_id = member_id
      where r.submission_id = registration_id
        and r.claimed_by is null
        and exists (
          select 1 from auth.users u
          where u.id = member_id and u.email_confirmed_at is not null
            and lower(u.email) = r.email
        );
    if not found then raise exception 'Registration does not match the signed-in account'; end if;
  else
    raise exception 'Invalid website registration event';
  end if;
end $$;
revoke all on function public.record_website_registration_event(bigint,text,uuid) from public, anon, authenticated;
grant execute on function public.record_website_registration_event(bigint,text,uuid) to service_role;

create function public.sync_website_registration_account(registration_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.website_registrations r
  set account_user_id = u.id,
      account_created_at = coalesce(r.account_created_at, u.created_at),
      email_verified_at = coalesce(r.email_verified_at, u.email_confirmed_at)
  from auth.users u
  where r.submission_id = registration_id
    and r.claimed_by is null
    and lower(u.email) = r.email
    and u.id = (
      select u2.id from auth.users u2
      where lower(u2.email) = r.email
      order by u2.created_at desc limit 1
    );
end $$;
revoke all on function public.sync_website_registration_account(bigint) from public, anon, authenticated;
grant execute on function public.sync_website_registration_account(bigint) to service_role;

create function public.track_website_registration_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  registration public.website_registrations;
begin
  if new.email is null then return new; end if;
  select r.* into registration from public.website_registrations r
  where r.email = lower(new.email)
    and r.claimed_by is null
  order by r.created_at desc, r.submission_id desc
  limit 1;
  if registration.submission_id is not null then
    update public.website_registrations
    set account_user_id = new.id,
        account_created_at = coalesce(account_created_at, new.created_at),
        email_verified_at = coalesce(email_verified_at, new.email_confirmed_at)
    where submission_id = registration.submission_id;
  end if;
  return new;
end $$;
revoke all on function public.track_website_registration_auth_user() from public, anon, authenticated;
grant execute on function public.track_website_registration_auth_user() to service_role;

create trigger website_registration_auth_insert
  after insert on auth.users
  for each row execute function public.track_website_registration_auth_user();
create trigger website_registration_auth_update
  after update of email, email_confirmed_at on auth.users
  for each row execute function public.track_website_registration_auth_user();

create function public.stamp_website_registration_claim()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.claimed_by is null and new.claimed_by is not null then
    new.claimed_at := coalesce(new.claimed_at, now());
    new.account_user_id := new.claimed_by;
    new.authenticated_at := coalesce(new.authenticated_at, now());
  end if;
  return new;
end $$;
revoke all on function public.stamp_website_registration_claim() from public, anon, authenticated, service_role;
create trigger website_registration_claim_stamp
  before update of claimed_by on public.website_registrations
  for each row execute function public.stamp_website_registration_claim();

-- Track accounts created before this progress tracker was installed.
update public.website_registrations r
set account_user_id = u.id,
    account_created_at = u.created_at,
    email_verified_at = u.email_confirmed_at
from auth.users u
where r.claimed_by is null
  and r.account_user_id is null
  and lower(u.email) = r.email
  and u.id = (
    select u2.id from auth.users u2
    where lower(u2.email) = r.email
    order by u2.created_at desc limit 1
  );
commit;
