-- Zoujj: Lahore Only managed package rename + copy refresh (Shahzeb Naveed brief).
-- Display names / features / notes / sort only. Internal package_tier enum keys
-- (gold_25k, platinum_50k, royal_100k) stay unchanged so existing rows & RPCs stay valid.
-- Fully idempotent: safe to re-run.

-- ---------- 1. Optional note column for package footnotes ----------
alter table public.packages
  add column if not exists note text;

-- ---------- 2. Update managed packages in-place by price_pkr (preserve FKs) ----------
-- Order: 25,000 → 50,000 → 100,000 (sort 7, 8, 9).

update public.packages set
  label = '25,000 Package — Lahore Only',
  tagline = null,
  advance_pkr = 10000,
  remaining_pkr = 15000,
  remaining_terms = 'Payable upon match confirmation (Rishta Tay Hone Par).',
  features = '[
    "1 Initial in-home family & lifestyle assessment visit",
    "High-quality curated profile recommendations matching your requirements",
    "Profile screening and basic quality filtering",
    "Controlled match access (families connect directly after mutual interest)",
    "Basic consultation and guidance support"
  ]'::jsonb,
  note = '(Note: One initial in-home assessment visit is included. The rest of the meeting scheduling, venues, and physical meetings will be managed by both families themselves.)',
  contact_limit = null,
  validity_days = null,
  sort = 7,
  active = true
where type = 'managed' and price_pkr = 25000;

insert into public.packages (
  type, label, price_pkr, contact_limit, validity_days, sort, active,
  tagline, advance_pkr, remaining_pkr, remaining_terms, features, note
)
select
  'managed', '25,000 Package — Lahore Only', 25000, null, null, 7, true,
  null, 10000, 15000,
  'Payable upon match confirmation (Rishta Tay Hone Par).',
  '[
    "1 Initial in-home family & lifestyle assessment visit",
    "High-quality curated profile recommendations matching your requirements",
    "Profile screening and basic quality filtering",
    "Controlled match access (families connect directly after mutual interest)",
    "Basic consultation and guidance support"
  ]'::jsonb,
  '(Note: One initial in-home assessment visit is included. The rest of the meeting scheduling, venues, and physical meetings will be managed by both families themselves.)'
where not exists (select 1 from public.packages where type = 'managed' and price_pkr = 25000);

update public.packages set
  label = '50,000 Package — Lahore Only',
  tagline = null,
  advance_pkr = 20000,
  remaining_pkr = 30000,
  remaining_terms = 'Payable upon match confirmation (Rishta Tay Hone Par).',
  features = '[
    "1 Initial in-home family & lifestyle assessment visit",
    "Priority profile search and tailored shortlisting based on your preferences",
    "In-depth profile and family verification (Lahore Only)",
    "Complete phone coordination and mutual interest confirmation with both families",
    "Meeting scheduling and time/venue coordination between matched families",
    "Post-meeting feedback follow-up and next-step guidance."
  ]'::jsonb,
  note = '(Note: One initial in-home assessment visit is included, and our team coordinates the meeting schedule remotely. The rest of the physical meetings will be managed by both families themselves, as physical presence of ZOUJJ consultant at meetings is exclusive to Platinum.)',
  contact_limit = null,
  validity_days = null,
  sort = 8,
  active = true
where type = 'managed' and price_pkr = 50000;

insert into public.packages (
  type, label, price_pkr, contact_limit, validity_days, sort, active,
  tagline, advance_pkr, remaining_pkr, remaining_terms, features, note
)
select
  'managed', '50,000 Package — Lahore Only', 50000, null, null, 8, true,
  null, 20000, 30000,
  'Payable upon match confirmation (Rishta Tay Hone Par).',
  '[
    "1 Initial in-home family & lifestyle assessment visit",
    "Priority profile search and tailored shortlisting based on your preferences",
    "In-depth profile and family verification (Lahore Only)",
    "Complete phone coordination and mutual interest confirmation with both families",
    "Meeting scheduling and time/venue coordination between matched families",
    "Post-meeting feedback follow-up and next-step guidance."
  ]'::jsonb,
  '(Note: One initial in-home assessment visit is included, and our team coordinates the meeting schedule remotely. The rest of the physical meetings will be managed by both families themselves, as physical presence of ZOUJJ consultant at meetings is exclusive to Platinum.)'
where not exists (select 1 from public.packages where type = 'managed' and price_pkr = 50000);

update public.packages set
  label = '100,000 Package — Platinum (Lahore Only)',
  tagline = null,
  advance_pkr = 30000,
  remaining_pkr = 70000,
  remaining_terms = 'Payable upon match confirmation (Rishta Tay Hone Par).',
  features = '[
    "Dedicated ZOUJJ consultant",
    "Individual attention",
    "Direct communication with prospective families",
    "End-to-end VIP support until the match is finalized"
  ]'::jsonb,
  note = null,
  contact_limit = null,
  validity_days = null,
  sort = 9,
  active = true
where type = 'managed' and price_pkr = 100000;

insert into public.packages (
  type, label, price_pkr, contact_limit, validity_days, sort, active,
  tagline, advance_pkr, remaining_pkr, remaining_terms, features, note
)
select
  'managed', '100,000 Package — Platinum (Lahore Only)', 100000, null, null, 9, true,
  null, 30000, 70000,
  'Payable upon match confirmation (Rishta Tay Hone Par).',
  '[
    "Dedicated ZOUJJ consultant",
    "Individual attention",
    "Direct communication with prospective families",
    "End-to-end VIP support until the match is finalized"
  ]'::jsonb,
  null
where not exists (select 1 from public.packages where type = 'managed' and price_pkr = 100000);

-- ---------- 3. User-facing admin-managed tier error (keep enum keys) ----------
create or replace function public.assert_managed_paid_tier(p_tier public.package_tier)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.is_big_package_tier(p_tier) then
    raise exception 'MANAGED_TIER: Admin-managed profiles require a paid matchmaking package (25k / 50k / Platinum 100k — not Free / DIY).'
      using errcode = '22023';
  end if;
end $$;

revoke all on function public.assert_managed_paid_tier(public.package_tier) from public, anon;
grant execute on function public.assert_managed_paid_tier(public.package_tier) to authenticated, service_role;
