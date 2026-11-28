-- Suspended accounts lose admin rights everywhere RLS checks them.
create or replace function public.admin_role() returns text
language sql stable security definer set search_path = public as $$
  select a.role from public.admin_users a join public.users u on u.id = a.user_id
  where a.user_id = auth.uid() and u.status = 'active'
$$;

create or replace function public.is_admin(roles text[] default array['super_admin','admin','editor','analyst']) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users a join public.users u on u.id = a.user_id
                 where a.user_id = auth.uid() and u.status = 'active' and a.role = any(roles))
$$;

-- Country drives gambling eligibility (bookmakers, affiliate links, ads), so users cannot change it once set;
-- support/admins can after checking.
create or replace function public.lock_profile_country() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.country_code is not null and new.country_code is distinct from old.country_code
     and auth.uid() is not null and not public.is_admin(array['super_admin','admin']) then
    raise exception 'Country cannot be changed in the app. Contact help@sifufinds.com.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.lock_profile_country() from public, anon, authenticated;
create trigger user_profiles_country_lock before update of country_code on public.user_profiles
  for each row execute function public.lock_profile_country();
