-- Client request: members cannot delete their own accounts. Admin deletion
-- (admin_delete_user) is unaffected. Route + UI already removed; this closes
-- the direct-RPC path too.
revoke execute on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to service_role;
commit
