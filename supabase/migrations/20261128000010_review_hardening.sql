-- Security hardening from review.

-- Functions inherit EXECUTE for PUBLIC by default, which made the earlier per-role revokes ineffective.
-- Supabase grants anon/authenticated/service_role explicitly, so only intended callers keep access.
revoke execute on all functions in schema public from public;

-- Predictions, analysis, saves and ads require an active, verified account with a completed profile
-- (age and terms are enforced when the profile is written).
create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.users u join public.user_profiles p on p.user_id = u.id
    where u.id = auth.uid() and u.status = 'active' and u.email_verified_at is not null
  )
$$;

-- Gambling ads are only served to eligible accounts, targeted by the verified profile country.
create or replace function public.active_ads(p_placement text, p_country char(2))
returns setof public.advertisements
language sql stable security definer set search_path = public as $$
  select a.* from public.advertisements a
  join public.advertising_campaigns c on c.id = a.campaign_id
  join public.user_profiles me on me.user_id = auth.uid() and me.country_code is not null
  where public.is_active_user()
    and a.active and a.placement = p_placement and c.status = 'active'
    and (c.starts_at is null or c.starts_at <= now()) and (c.ends_at is null or c.ends_at > now())
    and (cardinality(a.country_codes) = 0 or me.country_code = any(a.country_codes))
    and (cardinality(c.country_codes) = 0 or me.country_code = any(c.country_codes))
    and not exists (select 1 from public.countries co where co.code = me.country_code and co.gambling_status = 'prohibited')
  order by a.priority desc, a.created_at desc
$$;
revoke execute on function public.active_ads(text, char) from anon;

-- Only ads currently servable to the caller are counted; repeats are de-duplicated.
create or replace function public.record_ad_event(p_ad uuid, p_event text, p_country char(2) default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_event not in ('impression', 'click') then return; end if;
  if not exists (select 1 from public.active_ads((select placement from public.advertisements where id = p_ad), null) x where x.id = p_ad) then return; end if;
  if exists (select 1 from public.ad_events e where e.advertisement_id = p_ad and e.user_id = auth.uid() and e.event = p_event
             and e.created_at > now() - case p_event when 'impression' then interval '30 minutes' else interval '1 minute' end) then return; end if;
  insert into public.ad_events (advertisement_id, event, user_id, country_code)
  values (p_ad, p_event, auth.uid(), (select country_code from public.user_profiles where user_id = auth.uid()));
end $$;
revoke execute on function public.record_ad_event(uuid, text, char) from anon;
create index if not exists ad_events_user_dedupe on public.ad_events (advertisement_id, user_id, event, created_at);

-- A device token belongs to whoever is signed in on the device now (account switches move it).
create or replace function public.register_push_token(p_token text, p_platform text, p_device_name text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.push_tokens (user_id, token, platform, device_name, last_seen_at)
  values (auth.uid(), p_token, p_platform, p_device_name, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, device_name = excluded.device_name, last_seen_at = now();
end $$;
revoke execute on function public.register_push_token(text, text, text) from public, anon;
