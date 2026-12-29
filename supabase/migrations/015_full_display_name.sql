-- Zoujj · Display the member's full name on cards/requests (client decision).
-- Reverts 014's surname-initial format: privacy trade-off accepted — surnames
-- are public before requests are accepted. Full name only ever shows display
-- fields; contact details still require an accepted request.
create or replace function public.first_name(full_name text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(nullif(trim(coalesce(full_name, '')), ''), 'Member')
$$;
