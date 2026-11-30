-- Make the promotional-consent timestamp tamper-proof.
-- Fires on every write so a user cannot edit marketing_consent_at directly; the stamp only moves when consent changes.
create or replace function public.stamp_marketing_consent() returns trigger language plpgsql as $$
begin
  if not new.marketing_consent then new.marketing_consent_at := null;
  elsif tg_op = 'INSERT' or not old.marketing_consent then new.marketing_consent_at := now();
  else new.marketing_consent_at := old.marketing_consent_at;
  end if;
  return new;
end $$;
revoke execute on function public.stamp_marketing_consent() from public, anon, authenticated;
drop trigger user_profiles_marketing_consent on public.user_profiles;
create trigger user_profiles_marketing_consent before insert or update on public.user_profiles
  for each row execute function public.stamp_marketing_consent();
