-- All contact addresses are now info@sifufinds.com.
create or replace function public.lock_profile_country() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.country_code is not null and new.country_code is distinct from old.country_code
     and auth.uid() is not null and not public.is_admin(array['super_admin','admin']) then
    raise exception 'Country cannot be changed in the app. Contact info@sifufinds.com.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.lock_profile_country() from public, anon, authenticated;

create or replace function public.guard_profile_self_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- A stored mobile number can be changed but not removed (profiles from before it was required may still lack one).
  if old.phone_e164 is not null and new.phone_e164 is null then
    raise exception 'Mobile number is required' using errcode = 'P0001';
  end if;
  if auth.uid() is not null and not public.is_admin(array['super_admin','admin'])
     and (new.user_id, new.date_of_birth, new.terms_version, new.terms_accepted_at, new.privacy_accepted_at)
         is distinct from (old.user_id, old.date_of_birth, old.terms_version, old.terms_accepted_at, old.privacy_accepted_at) then
    raise exception 'Date of birth and terms acceptance cannot be changed in the app. Contact info@sifufinds.com.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.guard_profile_self_update() from public, anon, authenticated;

update public.app_settings set value = '"info@sifufinds.com"' where key = 'support_email' and value = '"help@sifufinds.com"';
