-- Zoujj · Display names distinguishable without exposing surnames.
-- Client note: bare first names ("Muhammad") collide constantly in Pakistan.
-- Show "Ahmed Raza K." / "Nimra Z." — all given names + last-name initial.
-- `first_name` feeds directory_page, member_profile, my_contact_requests,
-- my_blocks — one body change updates every call site.
create or replace function public.first_name(full_name text)
returns text language sql immutable set search_path = '' as $$
  with parts as (
    select regexp_split_to_array(nullif(trim(coalesce(full_name, '')), ''), '\s+') p
  )
  select case
    when p is null then 'Member'
    when array_length(p, 1) <= 1 then p[1]
    else array_to_string(p[1:array_length(p, 1) - 1], ' ')
         || ' ' || upper(left(p[array_length(p, 1)], 1)) || '.'
  end
  from parts
$$;
