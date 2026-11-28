-- Helpers, integrity triggers, auditing and retention

create or replace function public.admin_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.admin_users where user_id = auth.uid()
$$;

create or replace function public.is_admin(roles text[] default array['super_admin','admin','editor','analyst']) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid() and role = any(roles))
$$;

create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users where id = auth.uid() and status = 'active' and email_verified_at is not null)
$$;

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger bookmakers_updated before update on public.bookmakers for each row execute function public.touch_updated_at();
create trigger user_profiles_updated before update on public.user_profiles for each row execute function public.touch_updated_at();
create trigger user_preferences_updated before update on public.user_preferences for each row execute function public.touch_updated_at();
create trigger fixtures_updated before update on public.fixtures for each row execute function public.touch_updated_at();

-- Age check against the country's legal minimum (default 18).
create or replace function public.check_profile_age() returns trigger
language plpgsql security definer set search_path = public as $$
declare min_age int;
begin
  select coalesce(c.min_gambling_age, 18) into min_age from public.countries c where c.code = new.country_code;
  min_age := coalesce(min_age, 18);
  if new.date_of_birth > (current_date - make_interval(years => min_age)) then
    raise exception 'You must be at least % years old to use SifuFinds in your country', min_age using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger user_profiles_age before insert or update of date_of_birth, country_code on public.user_profiles
  for each row execute function public.check_profile_age();

-- Mirror auth.users into public.users and create profile/preferences from sign-up metadata.
create or replace function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.users (id, email, email_verified_at) values (new.id, new.email, new.email_confirmed_at);
  if m ? 'first_name' and m ? 'date_of_birth' then
    if coalesce((m->>'terms_accepted')::boolean, false) is not true then
      raise exception 'Terms and privacy policy must be accepted';
    end if;
    insert into public.user_profiles (user_id, first_name, last_name, country_code, date_of_birth, terms_version, terms_accepted_at, privacy_accepted_at, marketing_consent)
    values (new.id, m->>'first_name', coalesce(m->>'last_name', ''), upper(nullif(m->>'country_code', '')), (m->>'date_of_birth')::date,
            coalesce(m->>'terms_version', '1'), now(), now(), coalesce((m->>'marketing_consent')::boolean, false));
  end if;
  insert into public.user_preferences (user_id, notify_promotions) values (new.id, coalesce((m->>'marketing_consent')::boolean, false));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_auth_user();

create or replace function public.handle_auth_user_updated() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.users set email = new.email, email_verified_at = new.email_confirmed_at where id = new.id;
  return new;
end $$;
create trigger on_auth_user_updated after update of email, email_confirmed_at on auth.users for each row execute function public.handle_auth_user_updated();

-- Daily-active tracking (called by the app on open).
create or replace function public.touch_activity(p_platform text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.user_activity (user_id, day, platform) values (auth.uid(), current_date, p_platform) on conflict do nothing;
  update public.users set last_seen_at = now() where id = auth.uid();
end $$;

-- Published predictions are immutable; losing predictions can never be deleted.
create or replace function public.guard_predictions() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.published_at is not null then raise exception 'Published predictions cannot be deleted'; end if;
    return old;
  end if;
  if old.published_at is not null then
    if (new.fixture_id, new.market, new.pick, new.line, new.side, new.player_id, new.label, new.probability, new.raw_probability,
        new.fair_odds, new.odds_at_publish, new.bookmaker_at_publish, new.expected_value, new.confidence, new.published_at, new.version, new.data_quality)
       is distinct from
       (old.fixture_id, old.market, old.pick, old.line, old.side, old.player_id, old.label, old.probability, old.raw_probability,
        old.fair_odds, old.odds_at_publish, old.bookmaker_at_publish, old.expected_value, old.confidence, old.published_at, old.version, old.data_quality) then
      raise exception 'Published predictions are immutable; publish a new version instead';
    end if;
    if new.status not in ('published','superseded') then raise exception 'Published predictions can only be superseded'; end if;
  end if;
  if new.status = 'published' and old.status <> 'published' then
    if exists (select 1 from public.fixtures f where f.id = new.fixture_id and f.kickoff_at <= now()) then
      raise exception 'Predictions must be published before the event starts';
    end if;
    new.published_at := now();
  end if;
  return new;
end $$;
create trigger predictions_guard before update or delete on public.predictions for each row execute function public.guard_predictions();

create or replace function public.guard_prediction_insert() returns trigger
language plpgsql as $$
begin
  if new.status = 'published' then
    if exists (select 1 from public.fixtures f where f.id = new.fixture_id and f.kickoff_at <= now()) then
      raise exception 'Predictions must be published before the event starts';
    end if;
    new.published_at := now();
  else
    new.published_at := null;
  end if;
  return new;
end $$;
create trigger predictions_insert_guard before insert on public.predictions for each row execute function public.guard_prediction_insert();

-- Odds movement history.
create or replace function public.record_odds_history() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.odds is distinct from old.odds or new.status is distinct from old.status then
    insert into public.odds_history (fixture_id, bookmaker_id, market, pick, line, side, odds, status)
    values (new.fixture_id, new.bookmaker_id, new.market, new.pick, new.line, new.side, new.odds, new.status);
  end if;
  return new;
end $$;
create trigger bookmaker_odds_history after insert or update on public.bookmaker_odds for each row execute function public.record_odds_history();

-- Admin audit trail for every change made by an admin user to managed tables.
create or replace function public.audit_admin_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare rec_id text;
begin
  if auth.uid() is null or not exists (select 1 from public.admin_users where user_id = auth.uid()) then
    return coalesce(new, old);
  end if;
  rec_id := coalesce(to_jsonb(new), to_jsonb(old)) ->> (case when tg_table_name in ('app_settings') then 'key' when tg_table_name = 'admin_users' then 'user_id' when tg_table_name = 'prediction_results' then 'prediction_id' else 'id' end);
  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, before, after)
  values (auth.uid(), lower(tg_op), tg_table_name, rec_id,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['app_settings','sports','competitions','teams','bookmakers','bookmaker_countries','affiliate_links','bookmaker_offers',
    'predictions','prediction_results','accumulators','advertising_campaigns','advertisements','notifications','api_integrations','model_versions',
    'admin_users','countries','users','fixtures']
  loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_admin_change()', t || '_audit', t);
  end loop;
end $$;

-- Resolve the affiliate URL for a bookmaker/country/campaign (country-specific first, then global), or null if not offered there.
create or replace function public.resolve_affiliate_link(p_bookmaker uuid, p_country char(2), p_campaign text default null)
returns table (link_id uuid, url text)
language sql stable security definer set search_path = public as $$
  select l.id, coalesce(l.url, b.website_url)
  from public.bookmakers b
  join public.affiliate_links l on l.bookmaker_id = b.id and l.active
  where b.id = p_bookmaker and b.active
    and (p_country is null or exists (select 1 from public.bookmaker_countries bc where bc.bookmaker_id = b.id and bc.country_code = p_country and bc.active))
    and (p_country is null or not exists (select 1 from public.countries c where c.code = p_country and c.gambling_status = 'prohibited'))
    and (l.country_code is null or l.country_code = p_country)
  order by (l.country_code is not null) desc, (l.campaign = coalesce(p_campaign, 'default')) desc, l.priority desc
  limit 1
$$;

-- Bookmakers available in a country (for listings and odds comparison).
create or replace function public.bookmakers_for_country(p_country char(2))
returns setof public.bookmakers
language sql stable security definer set search_path = public as $$
  select b.* from public.bookmakers b
  where b.active
    and exists (select 1 from public.bookmaker_countries bc where bc.bookmaker_id = b.id and bc.country_code = p_country and bc.active)
    and not exists (select 1 from public.countries c where c.code = p_country and c.gambling_status = 'prohibited')
  order by b.featured desc, b.sort_order, b.name
$$;

-- Active ads for a placement and country.
create or replace function public.active_ads(p_placement text, p_country char(2))
returns setof public.advertisements
language sql stable security definer set search_path = public as $$
  select a.* from public.advertisements a
  join public.advertising_campaigns c on c.id = a.campaign_id
  where a.active and a.placement = p_placement and c.status = 'active'
    and (c.starts_at is null or c.starts_at <= now()) and (c.ends_at is null or c.ends_at > now())
    and (cardinality(a.country_codes) = 0 or p_country = any(a.country_codes))
    and (cardinality(c.country_codes) = 0 or p_country = any(c.country_codes))
    and not exists (select 1 from public.countries co where co.code = p_country and co.gambling_status = 'prohibited')
  order by a.priority desc, a.created_at desc
$$;

create or replace function public.record_ad_event(p_ad uuid, p_event text, p_country char(2) default null) returns void
language sql security definer set search_path = public as $$
  insert into public.ad_events (advertisement_id, event, user_id, country_code) values (p_ad, p_event, auth.uid(), p_country)
$$;

-- Performance rows (published predictions + settlement), consumed by the engine's summarise().
create or replace view public.prediction_performance_rows with (security_invoker = true) as
select p.id, p.published_at, p.market, p.confidence, p.probability, p.odds_at_publish, s.key as sport,
       coalesce(r.settlement, 'unresolved') as settlement, f.kickoff_at
from public.predictions p
join public.sports s on s.id = p.sport_id
join public.fixtures f on f.id = p.fixture_id
left join public.prediction_results r on r.prediction_id = p.id
where p.published_at is not null;

-- Admin analytics.
create or replace function public.admin_analytics(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'dau', (select count(*) from public.user_activity where day = current_date),
    'mau', (select count(distinct user_id) from public.user_activity where day > current_date - 30),
    'registrations', (select count(*) from public.users where created_at > now() - make_interval(days => p_days)),
    'verified', (select count(*) from public.users where email_verified_at is not null),
    'total_users', (select count(*) from public.users),
    'daily_active', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'users', n) order by day), '[]') from (select day, count(*) n from public.user_activity where day > current_date - p_days group by day) d),
    'favourite_sports', (select coalesce(jsonb_agg(jsonb_build_object('sport', s.name, 'users', n) order by n desc), '[]') from (select entity_id, count(*) n from public.user_favourites where entity_type = 'sport' group by entity_id) f join public.sports s on s.id = f.entity_id),
    'saved_predictions', (select count(*) from public.saved_predictions where created_at > now() - make_interval(days => p_days)),
    'affiliate_clicks', (select coalesce(jsonb_agg(jsonb_build_object('bookmaker', b.name, 'clicks', n) order by n desc), '[]') from (select bookmaker_id, count(*) n from public.affiliate_clicks where created_at > now() - make_interval(days => p_days) group by bookmaker_id) c join public.bookmakers b on b.id = c.bookmaker_id),
    'conversions', (select coalesce(jsonb_agg(jsonb_build_object('bookmaker', b.name, 'event', event, 'count', n) order by n desc), '[]') from (select bookmaker_id, event, count(*) n from public.affiliate_conversions where reported_at > now() - make_interval(days => p_days) group by 1, 2) c join public.bookmakers b on b.id = c.bookmaker_id),
    'ads', (select coalesce(jsonb_agg(jsonb_build_object('ad', a.title, 'impressions', i, 'clicks', c) order by c desc), '[]') from (select advertisement_id, count(*) filter (where event = 'impression') i, count(*) filter (where event = 'click') c from public.ad_events where created_at > now() - make_interval(days => p_days) group by 1) e join public.advertisements a on a.id = e.advertisement_id)
  );
end $$;

-- Retention policy.
create or replace function public.run_retention() returns void
language sql security definer set search_path = public as $$
  delete from public.odds_history where recorded_at < now() - interval '180 days';
  delete from public.api_logs where created_at < now() - interval '30 days';
  delete from public.ad_events where created_at < now() - interval '400 days';
  delete from public.job_runs where started_at < now() - interval '90 days';
  delete from public.user_activity where day < current_date - 400;
  update public.affiliate_clicks set ip_hash = null where created_at < now() - interval '90 days' and ip_hash is not null;
$$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('sifufinds-retention', '15 3 * * *', 'select public.run_retention()');
  end if;
end $$;
