begin;
create table public.website_registrations (
  submission_id bigint primary key,
  email text not null,
  details jsonb not null,
  photos jsonb not null default '[]',
  claimed_by uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.website_registrations enable row level security;
revoke all on public.website_registrations from public, anon, authenticated;
grant select, insert, update on public.website_registrations to service_role;
create index website_registrations_pending on public.website_registrations(email, submission_id desc) where claimed_by is null;

-- The server calls this only after preparing private photo variants. Recheck ownership
-- and lock both records so duplicate confirmations cannot apply a submission twice.
create function public.accept_website_registration(member_id uuid, registration_id bigint, prepared_keys uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  reg public.website_registrations;
  member public.profiles;
  incoming public.profiles;
  photo jsonb;
  photo_count int;
  has_primary boolean;
begin
  select r.* into strict reg from public.website_registrations r
  join auth.users u on lower(u.email) = r.email and u.email_confirmed_at is not null
  where u.id = member_id and r.submission_id = registration_id for update of r;
  if reg.claimed_by = member_id then return; end if;
  if reg.claimed_by is not null then raise exception 'Already claimed'; end if;
  select * into strict member from public.profiles where id = member_id for update;
  if member.status <> 'active' or member.is_profile_locked or member.is_admin_managed then
    raise exception 'Profile is locked';
  end if;
  incoming := jsonb_populate_record(member, reg.details);
  update public.profiles set
    relationship = incoming.relationship,
    full_name = incoming.full_name,
    gender = incoming.gender,
    date_of_birth = incoming.date_of_birth,
    marital_status = incoming.marital_status,
    children_details = incoming.children_details,
    children_count = incoming.children_count,
    height_cm = incoming.height_cm,
    complexion = incoming.complexion,
    religion = incoming.religion,
    sect = incoming.sect,
    education = incoming.education,
    profession = incoming.profession,
    monthly_income = incoming.monthly_income,
    country = incoming.country,
    province = incoming.province,
    home_city = incoming.home_city,
    city = incoming.city,
    area = incoming.area,
    house = incoming.house,
    house_size = incoming.house_size,
    father_occupation = incoming.father_occupation,
    mother_occupation = incoming.mother_occupation,
    father_birth_city = incoming.father_birth_city,
    mother_birth_city = incoming.mother_birth_city,
    brothers = incoming.brothers,
    sisters = incoming.sisters,
    brothers_married = incoming.brothers_married,
    sisters_married = incoming.sisters_married,
    mobile = incoming.mobile,
    email = incoming.email,
    disability = incoming.disability,
    disability_details = incoming.disability_details,
    photo_privacy = incoming.photo_privacy,
    comments = incoming.comments
  where id = member_id;
  select count(*), coalesce(bool_or(is_primary),false) into photo_count, has_primary
    from public.profile_photos where user_id = member_id;
  if not public.is_photo_exempt_profession(incoming.profession) then
    for photo in select value from jsonb_array_elements(reg.photos) loop
      exit when photo_count >= 3;
      continue when not ((photo->>'key')::uuid = any(prepared_keys));
      insert into public.profile_photos(user_id,url,storage_key,is_primary,sort_order)
        values(member_id, member_id::text || '/' || (photo->>'key'), (photo->>'key')::uuid, not has_primary, photo_count);
      has_primary := true;
      photo_count := photo_count + 1;
    end loop;
  end if;
  update public.website_registrations set claimed_by = member_id, details = '{}', photos = '[]'
    where submission_id = registration_id;
end $$;
revoke all on function public.accept_website_registration(uuid,bigint,uuid[]) from public, anon, authenticated;
grant execute on function public.accept_website_registration(uuid,bigint,uuid[]) to service_role;
commit;
