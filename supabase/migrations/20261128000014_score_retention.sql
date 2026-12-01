-- Keep known scores when a feed omits them.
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
      elapsed_minutes = excluded.elapsed_minutes,
      -- A feed that omits a score (ESPN scoreboards carry no half-time or regulation-time split) must not erase one already known.
      home_score = coalesce(excluded.home_score, fixtures.home_score), away_score = coalesce(excluded.away_score, fixtures.away_score),
      ht_home = coalesce(excluded.ht_home, fixtures.ht_home), ht_away = coalesce(excluded.ht_away, fixtures.ht_away),
      live_data_available = excluded.live_data_available;
    n := n + 1;
  end loop;
  return n;
end $$;
