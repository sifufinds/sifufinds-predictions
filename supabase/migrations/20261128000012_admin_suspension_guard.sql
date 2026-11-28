-- Only super admins may suspend accounts that hold an admin role, so a regular admin cannot lock out a super admin.
create or replace function public.guard_admin_suspension() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status <> 'active' and auth.uid() is not null
     and exists (select 1 from public.admin_users where user_id = new.id)
     and not public.is_admin(array['super_admin']) then
    raise exception 'Only a super admin can suspend an admin account' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.guard_admin_suspension() from public, anon, authenticated;
create trigger users_admin_suspension_guard before update of status on public.users
  for each row execute function public.guard_admin_suspension();
