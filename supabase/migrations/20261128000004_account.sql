-- Account deletion: removes the auth user (cascades to personal data); affiliate clicks/ad events are anonymised via ON DELETE SET NULL.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.delete_my_account() from anon;

-- Data export (GDPR subject access).
create or replace function public.export_my_data() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'user', (select to_jsonb(u) from public.users u where u.id = auth.uid()),
    'profile', (select to_jsonb(p) from public.user_profiles p where p.user_id = auth.uid()),
    'preferences', (select to_jsonb(p) from public.user_preferences p where p.user_id = auth.uid()),
    'favourites', (select coalesce(jsonb_agg(to_jsonb(f)), '[]') from public.user_favourites f where f.user_id = auth.uid()),
    'saved_predictions', (select coalesce(jsonb_agg(to_jsonb(s)), '[]') from public.saved_predictions s where s.user_id = auth.uid()),
    'accumulators', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.accumulators a where a.owner_user_id = auth.uid()),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('platform', platform, 'device_name', device_name, 'created_at', created_at)), '[]') from public.push_tokens t where t.user_id = auth.uid())
  )
$$;
revoke execute on function public.export_my_data() from anon;

-- Realtime for live scores and odds.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.fixtures, public.bookmaker_odds;
  end if;
end $$;
