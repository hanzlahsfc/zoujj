-- Zoujj V0.2.8: automatic profile codes (CITY-GENDER+AGE-5DIGITS, e.g.
-- LHR-B23-90435), PDF filename support and a simple profile-code audit log.
--
-- Safe to re-run.

begin;

alter table public.profiles add column if not exists profile_code text;
create unique index if not exists profiles_profile_code_key on public.profiles (profile_code) where profile_code is not null;

-- Map the member's city to a short code. Major Pakistani and overseas cities
-- have explicit codes; anything else falls back to the first three letters.
create or replace function public.profile_city_code(p_city text)
returns text language sql immutable set search_path = '' as $$
  with cleaned as (
    select trim(coalesce(p_city, '')) as city
  ),
  mapped as (
    select case upper(city)
      when 'LAHORE' then 'LHR'
      when 'FAISALABAD' then 'FSD'
      when 'KARACHI' then 'KHI'
      when 'ISLAMABAD' then 'ISB'
      when 'RAWALPINDI' then 'RWP'
      when 'MULTAN' then 'MUX'
      when 'PESHAWAR' then 'PEW'
      when 'QUETTA' then 'UET'
      when 'SIALKOT' then 'SKT'
      when 'GUJRANWALA' then 'GRW'
      when 'HYDERABAD' then 'HDD'
      when 'BAHAWALPUR' then 'BHV'
      when 'SARGODHA' then 'SGI'
      when 'SHEIKHUPURA' then 'SKP'
      when 'GUJRAT' then 'GJT'
      when 'JHELUM' then 'JLM'
      when 'KASUR' then 'KSR'
      when 'OKARA' then 'OKR'
      when 'SAHIWAL' then 'SWL'
      when 'VEHARI' then 'VHR'
      when 'CHINIOT' then 'CHT'
      when 'JHANG' then 'JHG'
      when 'MIANWALI' then 'MWI'
      when 'ATTOCK' then 'ATK'
      when 'CHAKWAL' then 'CHW'
      when 'DERA GHAZI KHAN' then 'DGK'
      when 'RAHIM YAR KHAN' then 'RYK'
      when 'SUKKUR' then 'SKZ'
      when 'LARKANA' then 'LRK'
      when 'NAWABSHAH' then 'NSH'
      when 'MIRPUR' then 'MPR'
      when 'MUZAFFARABAD' then 'MZD'
      when 'GILGIT' then 'GIL'
      when 'SKARDU' then 'KDU'
      when 'ABBOTTABAD' then 'ABT'
      when 'MANSEHRA' then 'MNS'
      when 'MARDAN' then 'MRD'
      when 'MINGORA' then 'SWT'
      when 'KOHAT' then 'KHT'
      when 'BANNU' then 'BNU'
      when 'DERA ISMAIL KHAN' then 'DIK'
      when 'CHARSADDA' then 'CHD'
      when 'NOWSHERA' then 'NZR'
      when 'SWABI' then 'SWB'
      when 'WAH CANTT' then 'WAH'
      when 'WAH' then 'WAH'
      when 'TAXILA' then 'TXL'
      when 'MURREE' then 'MRR'
      when 'KAMOKE' then 'KMK'
      when 'NAROWAL' then 'NRW'
      when 'HAFIZABAD' then 'HFZ'
      when 'MANDI BAHAUDDIN' then 'MBD'
      when 'DUBAI' then 'DXB'
      when 'ABU DHABI' then 'AUH'
      when 'SHARJAH' then 'SHJ'
      when 'DOHA' then 'DOH'
      when 'RIYADH' then 'RUH'
      when 'JEDDAH' then 'JED'
      when 'DAMMAM' then 'DMM'
      when 'MUSCAT' then 'MCT'
      when 'KUWAIT' then 'KWI'
      when 'KUWAIT CITY' then 'KWI'
      when 'MANAMA' then 'BAH'
      when 'LONDON' then 'LON'
      when 'MANCHESTER' then 'MAN'
      when 'BIRMINGHAM' then 'BHX'
      when 'BRADFORD' then 'BRD'
      when 'LEEDS' then 'LDS'
      when 'GLASGOW' then 'GLA'
      when 'TORONTO' then 'YYZ'
      when 'VANCOUVER' then 'YVR'
      when 'CALGARY' then 'YYC'
      when 'NEW YORK' then 'NYC'
      when 'CHICAGO' then 'CHI'
      when 'HOUSTON' then 'HOU'
      when 'DALLAS' then 'DFW'
      when 'LOS ANGELES' then 'LAX'
      when 'WASHINGTON' then 'WAS'
      when 'BOSTON' then 'BOS'
      when 'SYDNEY' then 'SYD'
      when 'MELBOURNE' then 'MEL'
      when 'PARIS' then 'PAR'
      when 'BERLIN' then 'BER'
      when 'FRANKFURT' then 'FRA'
      when 'MADRID' then 'MAD'
      when 'BARCELONA' then 'BCN'
      when 'ROME' then 'ROM'
      when 'MILAN' then 'MIL'
      when 'OSLO' then 'OSL'
      when 'STOCKHOLM' then 'STO'
      when 'COPENHAGEN' then 'CPH'
      when 'AMSTERDAM' then 'AMS'
      when 'BRUSSELS' then 'BRU'
      when 'DUBLIN' then 'DUB'
      else null
    end as code
    from cleaned
  )
  select coalesce(
    code,
    nullif(rpad(left(regexp_replace(upper(coalesce((select city from cleaned), '')), '[^A-Z]', '', 'g'), 3), 3, 'X'), ''),
    'ZZZ'
  ) from mapped
$$;

-- Generate a unique LHR-B23-90435 style code for a member.
create or replace function public.assign_profile_code(p_city text, p_gender public.gender_type, p_dob date)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_city text := public.profile_city_code(p_city);
  v_gender text := case p_gender when 'male' then 'B' when 'female' then 'G' else 'X' end;
  v_age int := case when p_dob is not null then greatest(18, extract(year from age(current_date, p_dob))::int) else 0 end;
  v_code text;
  i int;
begin
  for i in 1..100 loop
    v_code := v_city || '-' || v_gender || v_age::text || '-' || lpad((floor(random() * 90000) + 10000)::int::text, 5, '0');
    exit when not exists (select 1 from public.profiles where profile_code = v_code);
  end loop;
  return v_code;
end $$;

-- Assign a code once the profile becomes complete; keep it stable afterwards.
create or replace function public.set_profile_code()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_city text;
begin
  if new.profile_code is null and new.is_complete = true then
    v_city := coalesce(
      nullif(trim(coalesce(new.city, '')), ''),
      nullif(trim(coalesce(new.current_city_abroad, '')), ''),
      nullif(trim(coalesce(new.home_city, '')), ''),
      nullif(trim(coalesce(new.country, '')), ''),
      'Unknown'
    );
    new.profile_code := public.assign_profile_code(v_city, new.gender, new.date_of_birth);
  end if;
  return new;
end $$;

drop trigger if exists profiles_set_code on public.profiles;
create trigger profiles_set_code
  before insert or update of is_complete, city, current_city_abroad, home_city, country, gender, date_of_birth
  on public.profiles for each row execute function public.set_profile_code();

-- Simple log of every code assignment / PDF download.
create table if not exists public.profile_code_logs (
  id bigserial primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  profile_code text not null,
  event text not null,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists profile_code_logs_profile_idx on public.profile_code_logs (profile_id, created_at desc);

alter table public.profile_code_logs enable row level security;
revoke all on public.profile_code_logs from public, anon;
grant select, insert on public.profile_code_logs to authenticated, service_role;
grant usage, select on sequence public.profile_code_logs_id_seq to authenticated, service_role;
drop policy if exists "admins manage profile code logs" on public.profile_code_logs;
create policy "admins manage profile code logs" on public.profile_code_logs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.log_profile_code_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.profile_code is not null and (tg_op = 'INSERT' or old.profile_code is distinct from new.profile_code) then
    insert into public.profile_code_logs (profile_id, profile_code, event, actor_id)
    values (new.id, new.profile_code, 'code_assigned', auth.uid());
  end if;
  return new;
end $$;

drop trigger if exists profiles_log_code on public.profiles;
create trigger profiles_log_code
  after insert or update of profile_code on public.profiles
  for each row execute function public.log_profile_code_change();

-- Backfill existing complete profiles (trigger logs each assignment).
do $$
declare r record;
begin
  for r in
    select p.id,
           coalesce(
             nullif(trim(coalesce(p.city, '')), ''),
             nullif(trim(coalesce(p.current_city_abroad, '')), ''),
             nullif(trim(coalesce(p.home_city, '')), ''),
             nullif(trim(coalesce(p.country, '')), ''),
             'Unknown'
           ) as city,
           p.gender, p.date_of_birth
    from public.profiles p
    where p.profile_code is null and p.is_complete = true
  loop
    update public.profiles
    set profile_code = public.assign_profile_code(r.city, r.gender, r.date_of_birth)
    where id = r.id and profile_code is null;
  end loop;
end $$;

-- Expose profile_code on member_profile for the profile page / PDF.
drop function if exists public.member_profile(uuid);
create function public.member_profile(p_id uuid)
returns table(
  id uuid, display_name text, full_name text, mobile text, email text,
  city text, current_city text, area text, age int, gender public.gender_type,
  religion text, sect text, caste text, complexion text, marital_status text, height_cm smallint,
  education text, profession text, comments text, bio text,
  photo_keys text[], photo_privacy text, connected boolean,
  request_id uuid, request_status public.request_status, request_outgoing boolean,
  package_tier public.package_tier,
  marriage_timeline text, house_years smallint, city_years smallint,
  monthly_income text, house text, house_size text,
  brothers smallint, sisters smallint,
  brothers_married smallint, sisters_married smallint,
  children_details text, children_count smallint, home_city text,
  father_occupation text, mother_occupation text,
  father_birth_city text, mother_birth_city text,
  disability text, disability_details text,
  event_id uuid, is_admin_managed boolean, partner_preferences jsonb, profile_code text
) language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_is_managed boolean;
  v_shortlisted boolean := false;
  ok boolean;
  wa_ok boolean;
  v_me_event uuid;
begin
  perform public.require_complete_profile();
  if public.is_blocked(me, p_id) then return; end if;

  select p.event_id into v_me_event from public.profiles p where p.id = me;

  v_is_managed := public.is_viewer_admin_managed(me);
  if v_is_managed and p_id <> me then
    select exists (
      select 1 from public.managed_shortlists ms
      where ms.managed_user_id = me and ms.candidate_id = p_id
    ) into v_shortlisted;
    if not v_shortlisted then return; end if;
  end if;

  ok := public.is_connected(me, p_id);
  wa_ok := public.is_whatsapp_mutually_approved(me, p_id);

  return query
  select
    p.id,
    public.member_visible_name(p.full_name, p.id = me, ok),
    case
      when p.id = me then p.full_name
      when ok and public.reveal_full_name_when_connected() then p.full_name
      else null
    end,
    case when wa_ok and not p.is_admin_managed then p.mobile end,
    case when ok and not p.is_admin_managed then p.email end,
    p.city,
    coalesce(p.current_city_abroad, p.city),
    p.area,
    extract(year from age(p.date_of_birth))::int,
    p.gender,
    p.religion,
    p.sect,
    p.caste,
    p.complexion,
    p.marital_status,
    p.height_cm,
    p.education,
    p.profession,
    p.comments,
    p.bio,
    case
      when p.id = me then coalesce(
        array(
          select ph.url from public.profile_photos ph
          where ph.user_id = p.id and ph.moderation = 'approved'
          order by ph.is_primary desc, ph.sort_order
        ),
        '{}'::text[]
      )
      else public.member_visible_photo_urls(p.id)
    end,
    p.photo_privacy,
    ok,
    r.id,
    r.status,
    r.sender_id = me,
    p.package_tier,
    p.marriage_timeline,
    p.house_years,
    p.city_years,
    p.monthly_income,
    p.house,
    p.house_size,
    p.brothers,
    p.sisters,
    p.brothers_married,
    p.sisters_married,
    p.children_details,
    p.children_count,
    p.home_city,
    p.father_occupation,
    p.mother_occupation,
    p.father_birth_city,
    p.mother_birth_city,
    p.disability,
    p.disability_details,
    p.event_id,
    coalesce(p.is_admin_managed, false),
    p.partner_preferences,
    p.profile_code
  from public.profiles p
  left join lateral (
    select cr.* from public.contact_requests cr
    where (
      (cr.sender_id = me and cr.recipient_id = p.id)
      or (
        cr.sender_id = p.id
        and cr.recipient_id = me
        and cr.status::text not in ('pending_admin', 'admin_rejected')
      )
    )
    order by cr.created_at desc limit 1
  ) r on true
  where p.id = p_id
    and p.is_complete
    and (p.role = 'member' or p.id = me)
    and p.event_id is not distinct from v_me_event
    and (p.is_visible or ok or p.id = me or (v_shortlisted and p.is_admin_managed))
    and (p.status = 'active' or p.id = me);
end $$;
revoke execute on function public.member_profile(uuid) from public, anon;
grant execute on function public.member_profile(uuid) to authenticated, service_role;

-- Admin log reader for the member detail page.
create or replace function public.admin_profile_code_logs(p_profile uuid)
returns table(id bigint, profile_code text, event text, actor_name text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, l.profile_code, l.event, coalesce(a.full_name, 'System'), l.created_at
  from public.profile_code_logs l
  left join public.profiles a on a.id = l.actor_id
  where public.is_admin() and l.profile_id = p_profile
  order by l.created_at desc
  limit 50
$$;
revoke execute on function public.admin_profile_code_logs(uuid) from public, anon;
grant execute on function public.admin_profile_code_logs(uuid) to authenticated, service_role;

commit;
