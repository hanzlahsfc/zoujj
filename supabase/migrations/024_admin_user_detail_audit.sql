-- Viewing a member writes an admin audit event, so this RPC must be VOLATILE.
-- STABLE makes PostgREST run it in a read-only transaction and the page fails.
alter function public.admin_user_detail(uuid) volatile;
