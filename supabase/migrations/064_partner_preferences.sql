-- V0.2.4: structured Partner Preferences (age / height ranges, caste, maslak,
-- education, income range, marital status, complexion) stored as jsonb.
alter table public.profiles
  add column if not exists partner_preferences jsonb;
