-- Zoujj · recovered original WordPress form fields.
-- Adds the extra profile columns the original Elementor form collected:
-- relationship, complexion, income, housing, family details, photo privacy,
-- comments — plus province/country persistence (previously collected by the
-- wizard but never stored). All nullable; no changes to existing columns.

alter table public.profiles
  add column province text,
  add column relationship text,
  add column complexion text,
  add column monthly_income text,
  add column house text,
  add column house_size text,
  add column father_occupation text,
  add column mother_occupation text,
  add column father_birth_city text,
  add column mother_birth_city text,
  add column brothers smallint,
  add column sisters smallint,
  add column children_details text,
  add column children_count smallint,
  add column photo_privacy text,
  add column comments text;

alter table public.profiles
  add constraint profiles_family_counts check (
    (brothers is null or brothers between 0 and 20)
    and (sisters is null or sisters between 0 and 20)
    and (children_count is null or children_count between 0 and 20)
  ),
  add constraint profiles_comments_len check (comments is null or char_length(comments) <= 1000);
