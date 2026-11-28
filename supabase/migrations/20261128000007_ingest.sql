-- Provider ingestion functions (service role only). Rows arrive already normalised by the provider adapters.

create or replace function public.ingest_fixtures(p_provider text, p_sport text, p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  r jsonb; v_sport uuid; v_comp uuid; v_home uuid; v_away uuid; v_season uuid; n int := 0;
begin
  select id into v_sport from public.sports where key = p_sport;
  if v_sport is null then raise exception 'unknown sport %', p_sport; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    select id into v_comp from public.competitions where sport_id = v_sport and provider_refs->>p_provider = r#>>'{competition,providerId}';
    if v_comp is null then
      insert into public.competitions (sport_id, name, region, logo_url, provider_refs)
      values (v_sport, r#>>'{competition,name}', r#>>'{competition,country}', r#>>'{competition,logo}', jsonb_build_object(p_provider, r#>>'{competition,providerId}'))
      returning id into v_comp;
    end if;
    v_season := null;
    if r#>>'{competition,season}' is not null then
      insert into public.seasons (competition_id, name) values (v_comp, r#>>'{competition,season}')
      on conflict (competition_id, name) do update set name = excluded.name returning id into v_season;
    end if;
    select id into v_home from public.teams where sport_id = v_sport and provider_refs->>p_provider = r#>>'{home,providerId}';
    if v_home is null then
      insert into public.teams (sport_id, name, logo_url, provider_refs) values (v_sport, r#>>'{home,name}', r#>>'{home,logo}', jsonb_build_object(p_provider, r#>>'{home,providerId}')) returning id into v_home;
    end if;
    select id into v_away from public.teams where sport_id = v_sport and provider_refs->>p_provider = r#>>'{away,providerId}';
    if v_away is null then
      insert into public.teams (sport_id, name, logo_url, provider_refs) values (v_sport, r#>>'{away,name}', r#>>'{away,logo}', jsonb_build_object(p_provider, r#>>'{away,providerId}')) returning id into v_away;
    end if;
    insert into public.fixtures (sport_id, competition_id, season_id, home_team_id, away_team_id, kickoff_at, venue, status, elapsed_minutes,
                                 home_score, away_score, ht_home, ht_away, live_data_available, provider, provider_id)
    values (v_sport, v_comp, v_season, v_home, v_away, (r->>'kickoff')::timestamptz, r->>'venue', r->>'status', (r->>'elapsed')::smallint,
            (r->>'homeScore')::smallint, (r->>'awayScore')::smallint, (r->>'htHome')::smallint, (r->>'htAway')::smallint, r->>'status' = 'live', p_provider, r->>'providerId')
    on conflict (provider, provider_id) do update set
      kickoff_at = excluded.kickoff_at, venue = coalesce(excluded.venue, fixtures.venue), status = excluded.status,
      elapsed_minutes = excluded.elapsed_minutes, home_score = excluded.home_score, away_score = excluded.away_score,
      ht_home = excluded.ht_home, ht_away = excluded.ht_away, live_data_available = excluded.live_data_available;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.ingest_team_stats(p_provider text, p_fixture uuid, p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare r jsonb; v_team uuid; n int := 0; v_sport uuid;
begin
  select sport_id into v_sport from public.fixtures where id = p_fixture;
  for r in select * from jsonb_array_elements(p_rows) loop
    select id into v_team from public.teams where sport_id = v_sport and provider_refs->>p_provider = r->>'teamProviderId';
    continue when v_team is null;
    insert into public.team_statistics (fixture_id, team_id, xg, shots, shots_on_target, possession, corners, yellow_cards, red_cards, fouls, extra, provider)
    values (p_fixture, v_team, (r->>'xg')::numeric, (r->>'shots')::smallint, (r->>'shotsOnTarget')::smallint, (r->>'possession')::numeric,
            (r->>'corners')::smallint, (r->>'yellowCards')::smallint, (r->>'redCards')::smallint, (r->>'fouls')::smallint, coalesce(r->'extra', '{}'), p_provider)
    on conflict (fixture_id, team_id) do update set xg = excluded.xg, shots = excluded.shots, shots_on_target = excluded.shots_on_target,
      possession = excluded.possession, corners = excluded.corners, yellow_cards = excluded.yellow_cards, red_cards = excluded.red_cards,
      fouls = excluded.fouls, extra = excluded.extra, updated_at = now();
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.ingest_team_news(p_provider text, p_fixture uuid, p_injuries jsonb, p_lineups jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare r jsonb; v_team uuid; v_sport uuid;
begin
  select sport_id into v_sport from public.fixtures where id = p_fixture;
  if p_injuries is not null then
    delete from public.injuries where fixture_id = p_fixture and provider = p_provider;
    for r in select * from jsonb_array_elements(p_injuries) loop
      select id into v_team from public.teams where sport_id = v_sport and provider_refs->>p_provider = r->>'teamProviderId';
      continue when v_team is null;
      insert into public.injuries (team_id, fixture_id, kind, reason, provider, player_id)
      values (v_team, p_fixture, r->>'kind', concat_ws(' — ', r->>'playerName', r->>'reason'), p_provider, null);
    end loop;
  end if;
  if p_lineups is not null then
    for r in select * from jsonb_array_elements(p_lineups) loop
      select id into v_team from public.teams where sport_id = v_sport and provider_refs->>p_provider = r->>'teamProviderId';
      continue when v_team is null;
      insert into public.lineups (fixture_id, team_id, confirmed, formation, starters, substitutes)
      values (p_fixture, v_team, jsonb_array_length(coalesce(r->'starters', '[]')) > 0, r->>'formation', coalesce(r->'starters', '[]'), coalesce(r->'substitutes', '[]'))
      on conflict (fixture_id, team_id) do update set confirmed = excluded.confirmed, formation = excluded.formation,
        starters = excluded.starters, substitutes = excluded.substitutes, updated_at = now();
    end loop;
  end if;
end $$;

-- Odds for one fixture from one provider. Prices a bookmaker no longer offers are marked suspended, never deleted or invented.
create or replace function public.ingest_odds(p_provider text, p_fixture uuid, p_books jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare b jsonb; o jsonb; v_book uuid; n int := 0;
begin
  for b in select * from jsonb_array_elements(p_books) loop
    select id into v_book from public.bookmakers where (b->>'bookmakerKey') = any(odds_provider_keys) limit 1;
    if v_book is null then
      insert into public.bookmakers (slug, name, odds_provider_keys, active, sort_order)
      values (left(regexp_replace(lower(p_provider || '-' || (b->>'bookmakerKey')), '[^a-z0-9]+', '-', 'g'), 60), b->>'bookmakerName', array[b->>'bookmakerKey'], true, 500)
      on conflict (slug) do update set odds_provider_keys = array(select distinct unnest(bookmakers.odds_provider_keys || excluded.odds_provider_keys))
      returning id into v_book;
    end if;
    for o in select * from jsonb_array_elements(b->'outcomes') loop
      insert into public.bookmaker_odds (fixture_id, bookmaker_id, market, pick, line, side, odds, status, provider, provider_updated_at)
      values (p_fixture, v_book, o->>'market', o->>'pick', (o->>'line')::numeric, o->>'side', (o->>'odds')::numeric, 'open', p_provider, (b->>'updatedAt')::timestamptz)
      on conflict (fixture_id, bookmaker_id, market, pick, coalesce(line, -999), coalesce(side, '')) do update set
        odds = excluded.odds, status = 'open', provider_updated_at = excluded.provider_updated_at, updated_at = now();
      n := n + 1;
    end loop;
    update public.bookmaker_odds bo set status = 'suspended', updated_at = now()
    where bo.fixture_id = p_fixture and bo.bookmaker_id = v_book and bo.provider = p_provider and bo.status = 'open'
      and not exists (select 1 from jsonb_array_elements(b->'outcomes') x
                      where x->>'market' = bo.market and x->>'pick' = bo.pick
                        and (x->>'line')::numeric is not distinct from bo.line and (x->>'side') is not distinct from bo.side);
  end loop;
  return n;
end $$;

revoke execute on function public.ingest_fixtures(text, text, jsonb), public.ingest_team_stats(text, uuid, jsonb),
  public.ingest_team_news(text, uuid, jsonb, jsonb), public.ingest_odds(text, uuid, jsonb) from public, anon, authenticated;

-- Historical match records for model fitting (finished fixtures with optional xG).
create or replace view public.match_history with (security_invoker = true) as
select f.id, f.sport_id, f.competition_id, f.kickoff_at, f.home_team_id, f.away_team_id, f.home_score, f.away_score,
       hs.xg as home_xg, aws.xg as away_xg, f.neutral_venue
from public.fixtures f
left join public.team_statistics hs on hs.fixture_id = f.id and hs.team_id = f.home_team_id
left join public.team_statistics aws on aws.fixture_id = f.id and aws.team_id = f.away_team_id
where f.status = 'finished' and f.home_score is not null and f.away_score is not null;
