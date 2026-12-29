-- ZOUJJ: simplify marital status to two categories (client request, Dec 2026).
-- Old Never Married/Single values become First Marriage; Divorced, Widowed,
-- Separated and Others become Second Marriage. Details stay in comments.
-- Safe to re-run.

begin;

update public.profiles
set marital_status = case
  when marital_status ilike 'Never Married%' or marital_status ilike 'single%' then 'First Marriage'
  else 'Second Marriage'
end
where marital_status is not null
  and btrim(marital_status) <> ''
  and marital_status not in ('First Marriage', 'Second Marriage');

commit;
