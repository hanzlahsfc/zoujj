-- Zoujj · M05 Payments & Packages: manual-verification payments (no gateway).
-- Member picks a package -> uploads payment proof -> admin approves -> credits
-- + validity granted. Points spending is M07; credits just accumulate here.

-- ---------- enums ----------
create type public.package_type as enum ('diy_local', 'diy_intl', 'managed');
create type public.payment_status as enum ('pending', 'approved', 'rejected');

-- ---------- packages (client's fixed price book) ----------
create table public.packages (
  id smallint generated always as identity primary key,
  type public.package_type not null,
  label text not null,
  price_pkr int not null check (price_pkr > 0),
  contact_limit int,                -- null for managed service
  validity_days int,                -- null = unlimited / n/a
  sort smallint not null,
  active boolean not null default true
);
alter table public.packages enable row level security;
create policy "packages: members read active" on public.packages for select to authenticated
  using (active or public.is_admin());

insert into public.packages (type, label, price_pkr, contact_limit, validity_days, sort) values
  ('diy_local', 'Starter',   500,    5,  null, 1),
  ('diy_local', 'Standard',  1000,   15, null, 2),
  ('diy_local', 'Premium',   2000,   35, null, 3),
  ('diy_intl',  'Starter',   3000,   5,  30,   4),
  ('diy_intl',  'Standard',  7000,   15, 30,   5),
  ('diy_intl',  'Premium',   15000,  35, 30,   6),
  ('managed',   'Essential', 25000,  null, null, 7),
  ('managed',   'Premium',   50000,  null, null, 8),
  ('managed',   'VIP',       100000, null, null, 9);

-- ---------- credit columns on profiles ----------
alter table public.profiles
  add column contact_credits int not null default 0 check (contact_credits >= 0),
  add column package_valid_until timestamptz;

-- ---------- transactions ----------
create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  package_id smallint not null references public.packages,
  proof_path text not null,
  member_note text,
  status public.payment_status not null default 'pending',
  admin_note text,
  reviewed_by uuid references auth.users,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index payment_tx_user_idx on public.payment_transactions (user_id, created_at desc);
create index payment_tx_pending_idx on public.payment_transactions (created_at) where status = 'pending';
alter table public.payment_transactions enable row level security;
-- members read their own history; writes go through definer RPCs only
create policy "payments: member reads own" on public.payment_transactions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---------- private storage bucket for proofs ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 5242880, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

create policy "proofs: member uploads own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "proofs: member reads own, admin reads all" on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "proofs: member deletes own pending" on storage.objects for delete to authenticated
  using (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- member RPC: submit a payment for review ----------
-- One pending request at a time keeps the admin queue honest.
create or replace function public.submit_payment_request(p_package_id smallint, p_proof_path text, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  rid uuid;
begin
  perform public.require_complete_profile();
  perform public.rate_limit_me('payment_submit', 5, 1);
  if not exists (select 1 from public.packages where id = p_package_id and active) then
    raise exception 'package not found' using errcode = '22023';
  end if;
  if exists (select 1 from public.payment_transactions where user_id = me and status = 'pending') then
    raise exception 'You already have a payment awaiting review.' using errcode = '22023';
  end if;
  if p_proof_path is null or not p_proof_path like me::text || '/%' then
    raise exception 'invalid proof' using errcode = '22023';
  end if;
  insert into public.payment_transactions (user_id, package_id, proof_path, member_note)
  values (me, p_package_id, p_proof_path, left(coalesce(p_note, ''), 200)) returning id into rid;
  insert into public.events (user_id, event_type, target_id, meta)
  values (me, 'payment.submitted', rid, jsonb_build_object('package_id', p_package_id));
  return rid;
end $$;
revoke execute on function public.submit_payment_request(smallint, text, text) from public, anon;

-- ---------- admin: queue + review ----------
create or replace function public.admin_payments(p_status public.payment_status default 'pending',
  p_limit int default 50, p_offset int default 0)
returns table(id uuid, user_id uuid, member_name text, member_email text, package_label text,
              package_type public.package_type, price_pkr int, contact_limit int, validity_days int,
              proof_path text, member_note text, status public.payment_status,
              admin_note text, created_at timestamptz, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
  select t.id, t.user_id, p.full_name, u.email::text, pk.label, pk.type, pk.price_pkr, pk.contact_limit,
         pk.validity_days, t.proof_path, t.member_note, t.status, t.admin_note, t.created_at,
         count(*) over ()
  from public.payment_transactions t
  join public.packages pk on pk.id = t.package_id
  join public.profiles p on p.id = t.user_id
  join auth.users u on u.id = t.user_id
  where t.status = p_status
  order by t.created_at asc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;
revoke execute on function public.admin_payments(public.payment_status, int, int) from public, anon;

create or replace function public.admin_review_payment(p_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t record;
  pk record;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select * into t from public.payment_transactions where id = p_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if t.status <> 'pending' then raise exception 'already reviewed' using errcode = '22023'; end if;
  select * into pk from public.packages where id = t.package_id;

  update public.payment_transactions set
    status = case when p_approve then 'approved'::public.payment_status else 'rejected'::public.payment_status end,
    admin_note = left(coalesce(p_note, ''), 200),
    reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_id;

  if p_approve then
    update public.profiles set
      contact_credits = contact_credits + coalesce(pk.contact_limit, 0),
      package_valid_until = case
        when pk.validity_days is null then package_valid_until
        else greatest(coalesce(package_valid_until, now()), now()) + make_interval(days => pk.validity_days)
      end
    where id = t.user_id;
  end if;

  insert into public.events (user_id, event_type, target_id, meta)
  values (t.user_id, 'payment.' || case when p_approve then 'approved' else 'rejected' end, p_id,
          jsonb_build_object('package_id', t.package_id, 'price_pkr', pk.price_pkr, 'admin_note', p_note));
  perform public.admin_log('admin.payment_' || case when p_approve then 'approve' else 'reject' end,
    t.user_id, jsonb_build_object('transaction', p_id, 'package', pk.label, 'price_pkr', pk.price_pkr));
end $$;
revoke execute on function public.admin_review_payment(uuid, boolean, text) from public, anon;
