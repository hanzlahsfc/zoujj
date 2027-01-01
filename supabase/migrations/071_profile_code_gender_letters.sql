-- Zoujj V0.3.2: profile codes use F for female and M for male
-- (e.g. LHR-F29-1-56643 and LHR-M63-2-63754).
--
-- Safe to re-run.

begin;

create or replace function public.assign_profile_code(
  p_city text,
  p_gender public.gender_type,
  p_dob date,
  p_marital_status text
)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_city text := public.profile_city_code(p_city);
  v_gender text := case p_gender when 'male' then 'M' when 'female' then 'F' else 'X' end;
  v_age int := case when p_dob is not null then greatest(18, extract(year from age(current_date, p_dob))::int) else 0 end;
  v_marriage text := public.profile_marriage_code(p_marital_status);
  v_code text;
  i int;
begin
  for i in 1..100 loop
    v_code := v_city || '-' || v_gender || v_age::text || '-' || v_marriage || '-' || lpad((floor(random() * 90000) + 10000)::int::text, 5, '0');
    exit when not exists (select 1 from public.profiles where profile_code = v_code);
  end loop;
  return v_code;
end $$;

-- Backfill existing G/B gender segments into F/M.
do $$
begin
  update public.profiles
  set profile_code = regexp_replace(profile_code, '^([A-Z]{3})-G([0-9]+)-', '\1-F\2-')
  where profile_code ~ '^[A-Z]{3}-G[0-9]+-';

  update public.profiles
  set profile_code = regexp_replace(profile_code, '^([A-Z]{3})-B([0-9]+)-', '\1-M\2-')
  where profile_code ~ '^[A-Z]{3}-B[0-9]+-';
end $$;

commit;
