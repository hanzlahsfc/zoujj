-- Zoujj · M05 fix: ensure all 9 package tiers exist and are active.
-- Idempotent: safe to re-run. Re-activates any that were deactivated,
-- inserts any that are missing (on conflict updates to ensure they match spec).

-- Pre-check: if duplicate (type,label) rows exist, abort with a clear message
-- because payment_transactions.package_id references packages, and we can't
-- safely deduplicate without reassigning foreign keys.
do $$ 
declare
  dup record;
begin
  for dup in 
    select type, label, count(*) as cnt
    from public.packages
    group by type, label
    having count(*) > 1
  loop
    raise exception 'Duplicate package found: type=%, label=%, count=%. Cannot add unique constraint until duplicates are resolved manually.',
      dup.type, dup.label, dup.cnt using errcode = '23505';
  end loop;
end $$;

-- Add unique constraint (drop if exists, then add) BEFORE the upsert.
-- This ensures ON CONFLICT (type, label) has a constraint to match against.
alter table public.packages drop constraint if exists packages_type_label_key;
alter table public.packages add constraint packages_type_label_key unique (type, label);

-- Upsert all 9 packages from the spec (docs/milestones.md).
-- DIY Local: 500 / 1,000 / 2,000 PKR (5 / 15 / 35 contacts, unlimited)
-- DIY Intl: 3,000 / 7,000 / 15,000 PKR (5 / 15 / 35 contacts, 30 days)
-- Managed: 25,000 / 50,000 / 100,000 PKR (managed service)
insert into public.packages (type, label, price_pkr, contact_limit, validity_days, sort, active) values
  ('diy_local', 'Starter',   500,    5,  null, 1, true),
  ('diy_local', 'Standard',  1000,   15, null, 2, true),
  ('diy_local', 'Premium',   2000,   35, null, 3, true),
  ('diy_intl',  'Starter',   3000,   5,  30,   4, true),
  ('diy_intl',  'Standard',  7000,   15, 30,   5, true),
  ('diy_intl',  'Premium',   15000,  35, 30,   6, true),
  ('managed',   'Essential', 25000,  null, null, 7, true),
  ('managed',   'Premium',   50000,  null, null, 8, true),
  ('managed',   'VIP',       100000, null, null, 9, true)
on conflict (type, label) do update set
  price_pkr = excluded.price_pkr,
  contact_limit = excluded.contact_limit,
  validity_days = excluded.validity_days,
  sort = excluded.sort,
  active = true;  -- re-activate if it was deactivated
