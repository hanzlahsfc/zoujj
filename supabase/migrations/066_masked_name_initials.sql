-- Zoujj V0.2.6: privacy-first name masking shows the first letter of every
-- name part ("Ahmed Raza Khan" -> "M.A.K", "Ayesha Khan" -> "A.K",
-- "ayesha" -> "A") so no given / second / family name is visible before a
-- connection is accepted. Callers still reveal full_name after acceptance.

create or replace function public.masked_name(full_name text)
returns text language sql immutable set search_path = '' as $$
  with parts as (
    select array(
      select upper(left(part, 1))
      from regexp_split_to_table(btrim(coalesce(full_name, '')), '\s+') as part
      where part <> ''
    ) as initials
  )
  select case
    when initials is null or cardinality(initials) = 0 then 'Member'
    else array_to_string(initials, '.')
  end from parts
$$;
