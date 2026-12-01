-- Users may edit their own name, contact details and consent choices; date of birth and legal acceptance records stay as written at sign-up.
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
    raise exception 'Date of birth and terms acceptance cannot be changed in the app. Contact help@sifufinds.com.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.guard_profile_self_update() from public, anon, authenticated;
create trigger user_profiles_self_guard before update on public.user_profiles
  for each row execute function public.guard_profile_self_update();

-- Profiles are created only by the sign-up trigger, which enforces terms, age and the mobile number.
drop policy profiles_self_insert on public.user_profiles;

-- Inbox rows: users can only mark them read (changing notification_id would expose other notifications).
revoke update on public.user_notifications from anon, authenticated;
grant update (read_at) on public.user_notifications to authenticated;
