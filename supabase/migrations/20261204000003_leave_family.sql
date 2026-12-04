create or replace function public.leave_family()
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.family_access
  set revoked_at = now(), member_id = null
  where user_id = auth.uid() and revoked_at is null;
end $$;

revoke execute on function public.leave_family() from public, anon;
grant execute on function public.leave_family() to authenticated;
