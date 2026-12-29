-- Zoujj · admin dashboard upgrade: same admin_metrics RPC, extra read-only fields.
-- - signups_by_day: all 14 days (zero days included), Pakistan time
-- - funnel: complete / with approved photo / received-or-sent a request
-- - recent_signups (8) and recent_admin activity (8, excluding page views)
create or replace function public.admin_metrics()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'members', (select count(*) from public.profiles),
    'complete', (select count(*) from public.profiles where is_complete),
    'incomplete', (select count(*) from public.profiles where not is_complete),
    'suspended', (select count(*) from public.profiles where status = 'suspended'),
    'male', (select count(*) from public.profiles where gender = 'male'),
    'female', (select count(*) from public.profiles where gender = 'female'),
    'signups_today', (select count(*) from public.profiles where created_at >= date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'),
    'signups_7d', (select count(*) from public.profiles where created_at >= now() - interval '7 days'),
    'signups_30d', (select count(*) from public.profiles where created_at >= now() - interval '30 days'),
    'photos_pending', (select count(*) from public.profile_photos where moderation = 'pending'),
    'requests_total', (select count(*) from public.contact_requests),
    'requests_accepted', (select count(*) from public.contact_requests where status = 'accepted'),
    'requests_pending', (select count(*) from public.contact_requests where status = 'pending'),
    'blocks', (select count(*) from public.blocks),
    'with_photo', (select count(*) from public.profiles p where p.is_complete
                    and exists (select 1 from public.profile_photos ph where ph.user_id = p.id and ph.moderation = 'approved')),
    'with_request', (select count(*) from public.profiles p where p.is_complete
                    and exists (select 1 from public.contact_requests r where p.id in (r.sender_id, r.recipient_id))),
    'signups_by_day', (select jsonb_agg(jsonb_build_object('day', d, 'n', coalesce(c.n, 0)) order by d)
        from generate_series((now() at time zone 'Asia/Karachi')::date - 13, (now() at time zone 'Asia/Karachi')::date, interval '1 day') g(d)
        left join (select (created_at at time zone 'Asia/Karachi')::date dt, count(*) n from public.profiles
                   where created_at >= now() - interval '15 days' group by 1) c on c.dt = g.d::date),
    'recent_signups', (select coalesce(jsonb_agg(s order by s.created_at desc), '[]'::jsonb) from (
        select p.id, p.full_name, p.city, p.is_complete, p.status, p.created_at, u.email,
               (select ph.url from public.profile_photos ph where ph.user_id = p.id order by ph.is_primary desc, ph.sort_order limit 1) photo
        from public.profiles p join auth.users u on u.id = p.id
        order by p.created_at desc limit 8) s),
    'recent_admin', (select coalesce(jsonb_agg(a order by a.id desc), '[]'::jsonb) from (
        select e.id, e.event_type, e.target_id, e.created_at,
               coalesce(ap.full_name, au.email) actor, tp.full_name target
        from public.events e
        left join public.profiles ap on ap.id = e.user_id
        left join auth.users au on au.id = e.user_id
        left join public.profiles tp on tp.id = e.target_id
        where e.event_type like 'admin.%' and e.event_type <> 'admin.view_user'
        order by e.id desc limit 8) a)
  );
end $$;
