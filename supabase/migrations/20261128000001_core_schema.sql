-- SifuFinds Sports Predictions: core relational schema
create extension if not exists pgcrypto;
create extension if not exists citext;

-- ---------- Reference ----------
create table public.countries (
  code char(2) primary key,
  name text not null,
  currency char(3),
  min_gambling_age smallint not null default 18,
  gambling_status text not null default 'allowed' check (gambling_status in ('allowed','restricted','prohibited')),
  regulator text,
  rg_info text,
  rg_helpline text,
  active boolean not null default true
);

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  description text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

-- ---------- Users ----------
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email citext not null,
  email_verified_at timestamptz,
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create table public.user_profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  first_name text not null check (length(first_name) between 1 and 80),
  last_name text not null check (length(last_name) between 1 and 80),
  country_code char(2) references public.countries(code),
  date_of_birth date not null,
  terms_version text not null,
  terms_accepted_at timestamptz not null,
  privacy_accepted_at timestamptz not null,
  marketing_consent boolean not null default false,
  ad_personalisation_consent boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.user_preferences (
  user_id uuid primary key references public.users(id) on delete cascade,
  odds_format text not null default 'decimal' check (odds_format in ('decimal','fractional','american')),
  timezone text,
  notify_daily_best boolean not null default true,
  notify_accumulators boolean not null default true,
  notify_upcoming boolean not null default false,
  notify_prediction_updates boolean not null default true,
  notify_team_news boolean not null default false,
  notify_odds_movements boolean not null default false,
  notify_results boolean not null default true,
  notify_promotions boolean not null default false,
  notify_sponsored boolean not null default false,
  notify_telegram boolean not null default true,
  quiet_hours_start smallint check (quiet_hours_start between 0 and 23),
  quiet_hours_end smallint check (quiet_hours_end between 0 and 23),
  updated_at timestamptz not null default now()
);

create table public.user_activity (
  user_id uuid not null references public.users(id) on delete cascade,
  day date not null default current_date,
  platform text,
  primary key (user_id, day)
);

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  token text not null unique,
  platform text check (platform in ('ios','android','web')),
  device_name text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- ---------- Sports data ----------
create table public.sports (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  model_type text not null default 'none' check (model_type in ('goals','points','sets','elo','none')),
  has_draw boolean not null default false,
  active boolean not null default false,
  sort_order int not null default 100,
  icon text
);

create table public.competitions (
  id uuid primary key default gen_random_uuid(),
  sport_id uuid not null references public.sports(id) on delete cascade,
  country_code char(2) references public.countries(code),
  region text,
  name text not null,
  logo_url text,
  tier smallint,
  featured boolean not null default false,
  active boolean not null default true,
  provider_refs jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create unique index competitions_provider_ref_idx on public.competitions ((provider_refs->>'api_football')) where provider_refs ? 'api_football';
create index on public.competitions (sport_id, active);

create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  name text not null,
  start_date date,
  end_date date,
  is_current boolean not null default false,
  unique (competition_id, name)
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  sport_id uuid not null references public.sports(id) on delete cascade,
  name text not null,
  short_name text,
  country_code char(2) references public.countries(code),
  logo_url text,
  provider_refs jsonb not null default '{}'::jsonb,
  aliases text[] not null default '{}'
);
create unique index teams_provider_ref_idx on public.teams (sport_id, (provider_refs->>'api_football')) where provider_refs ? 'api_football';
create index teams_name_trgm_idx on public.teams using gin (to_tsvector('simple', name));

create table public.players (
  id uuid primary key default gen_random_uuid(),
  sport_id uuid not null references public.sports(id) on delete cascade,
  team_id uuid references public.teams(id) on delete set null,
  name text not null,
  position text,
  provider_refs jsonb not null default '{}'::jsonb
);
create unique index players_provider_ref_idx on public.players (sport_id, (provider_refs->>'api_football')) where provider_refs ? 'api_football';

create table public.fixtures (
  id uuid primary key default gen_random_uuid(),
  sport_id uuid not null references public.sports(id),
  competition_id uuid not null references public.competitions(id),
  season_id uuid references public.seasons(id),
  home_team_id uuid not null references public.teams(id),
  away_team_id uuid not null references public.teams(id),
  kickoff_at timestamptz not null,
  venue text,
  neutral_venue boolean not null default false,
  status text not null default 'scheduled' check (status in ('scheduled','live','finished','postponed','cancelled','abandoned')),
  elapsed_minutes smallint,
  home_score smallint,
  away_score smallint,
  ht_home smallint,
  ht_away smallint,
  weather jsonb,
  live_data_available boolean not null default false,
  provider text not null,
  provider_id text not null,
  updated_at timestamptz not null default now(),
  unique (provider, provider_id),
  check (home_team_id <> away_team_id)
);
create index on public.fixtures (kickoff_at);
create index on public.fixtures (sport_id, status, kickoff_at);
create index on public.fixtures (competition_id, kickoff_at);
create index on public.fixtures (home_team_id, kickoff_at);
create index on public.fixtures (away_team_id, kickoff_at);

create table public.team_statistics (
  fixture_id uuid not null references public.fixtures(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  xg numeric(5,2),
  shots smallint, shots_on_target smallint,
  possession numeric(5,2),
  corners smallint, yellow_cards smallint, red_cards smallint, fouls smallint,
  extra jsonb not null default '{}'::jsonb,
  provider text not null,
  updated_at timestamptz not null default now(),
  primary key (fixture_id, team_id)
);

create table public.player_statistics (
  fixture_id uuid not null references public.fixtures(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  team_id uuid references public.teams(id) on delete set null,
  minutes smallint, goals smallint, assists smallint, shots smallint, shots_on_target smallint,
  xg numeric(5,2), yellow_cards smallint, red_cards smallint, rating numeric(4,2),
  extra jsonb not null default '{}'::jsonb,
  primary key (fixture_id, player_id)
);
create index on public.player_statistics (player_id);

create table public.injuries (
  id uuid primary key default gen_random_uuid(),
  player_id uuid references public.players(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  fixture_id uuid references public.fixtures(id) on delete cascade,
  kind text not null check (kind in ('injury','suspension','doubtful','other')),
  reason text,
  reported_at timestamptz not null default now(),
  provider text not null
);
create index on public.injuries (team_id, reported_at desc);
create index on public.injuries (fixture_id);

create table public.lineups (
  fixture_id uuid not null references public.fixtures(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  confirmed boolean not null default false,
  formation text,
  starters jsonb not null default '[]'::jsonb,
  substitutes jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (fixture_id, team_id)
);

-- ---------- Bookmakers & affiliates ----------
create table public.bookmakers (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  logo_url text,
  website_url text,
  supported_currencies text[] not null default '{}',
  welcome_bonus text,
  terms_url text,
  terms_text text,
  licence_info text,
  featured boolean not null default false,
  active boolean not null default true,
  sort_order int not null default 100,
  tracking_params jsonb not null default '{}'::jsonb,
  odds_provider_keys text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.bookmaker_countries (
  bookmaker_id uuid not null references public.bookmakers(id) on delete cascade,
  country_code char(2) not null references public.countries(code),
  licensed boolean not null default true,
  licence_number text,
  welcome_bonus text,
  active boolean not null default true,
  primary key (bookmaker_id, country_code)
);
create index on public.bookmaker_countries (country_code) where active;

create table public.affiliate_links (
  id uuid primary key default gen_random_uuid(),
  bookmaker_id uuid not null references public.bookmakers(id) on delete cascade,
  country_code char(2) references public.countries(code),
  campaign text not null default 'default',
  url text not null check (url ~ '^https://'),
  tracking_params jsonb not null default '{}'::jsonb,
  priority int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.affiliate_links (bookmaker_id, country_code, campaign) where active;

create table public.bookmaker_offers (
  id uuid primary key default gen_random_uuid(),
  bookmaker_id uuid not null references public.bookmakers(id) on delete cascade,
  title text not null,
  description text,
  terms text not null,
  country_codes char(2)[] not null default '{}',
  campaign text not null default 'offer',
  starts_at timestamptz,
  ends_at timestamptz,
  featured boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.affiliate_clicks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references public.users(id) on delete set null,
  bookmaker_id uuid not null references public.bookmakers(id) on delete cascade,
  affiliate_link_id uuid references public.affiliate_links(id) on delete set null,
  country_code char(2),
  campaign text,
  source_type text check (source_type in ('prediction','accumulator','offer','advertisement','listing','odds','other')),
  source_id uuid,
  platform text,
  ip_hash text
);
create index on public.affiliate_clicks (created_at desc);
create index on public.affiliate_clicks (bookmaker_id, created_at desc);

-- Conversions only exist when reported by an affiliate programme.
create table public.affiliate_conversions (
  id uuid primary key default gen_random_uuid(),
  bookmaker_id uuid not null references public.bookmakers(id) on delete cascade,
  click_id uuid references public.affiliate_clicks(id) on delete set null,
  event text not null check (event in ('registration','first_deposit','deposit','revenue')),
  amount numeric(12,2),
  currency char(3),
  external_ref text,
  occurred_at timestamptz,
  reported_at timestamptz not null default now(),
  source text not null default 'partner_report',
  unique (bookmaker_id, external_ref, event)
);

create table public.bookmaker_odds (
  id uuid primary key default gen_random_uuid(),
  fixture_id uuid not null references public.fixtures(id) on delete cascade,
  bookmaker_id uuid not null references public.bookmakers(id) on delete cascade,
  market text not null,
  pick text not null,
  line numeric(6,2),
  side text,
  odds numeric(8,3) not null check (odds > 1),
  status text not null default 'open' check (status in ('open','suspended')),
  provider text not null,
  provider_updated_at timestamptz,
  updated_at timestamptz not null default now()
);
create unique index bookmaker_odds_key on public.bookmaker_odds (fixture_id, bookmaker_id, market, pick, coalesce(line, -999), coalesce(side, ''));
create index on public.bookmaker_odds (fixture_id, market);

create table public.odds_history (
  id bigint generated always as identity primary key,
  fixture_id uuid not null references public.fixtures(id) on delete cascade,
  bookmaker_id uuid not null references public.bookmakers(id) on delete cascade,
  market text not null, pick text not null, line numeric(6,2), side text,
  odds numeric(8,3) not null,
  status text not null,
  recorded_at timestamptz not null default now()
);
create index on public.odds_history (fixture_id, market, pick, recorded_at);

-- ---------- Models & predictions ----------
create table public.model_versions (
  id uuid primary key default gen_random_uuid(),
  sport_key text not null,
  name text not null,
  version text not null,
  params jsonb not null default '{}'::jsonb,
  training_matches int,
  trained_at timestamptz not null default now(),
  active boolean not null default false,
  notes text,
  unique (sport_key, name, version)
);

create table public.model_performance (
  id uuid primary key default gen_random_uuid(),
  model_version_id uuid not null references public.model_versions(id) on delete cascade,
  market text not null default 'ALL',
  source text not null check (source in ('backtest','live')),
  period_start date, period_end date,
  forecasts int not null,
  brier numeric(8,5), log_loss numeric(8,5), ece numeric(8,5),
  bins jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.model_performance (model_version_id, market, created_at desc);

create table public.prediction_analysis (
  id uuid primary key default gen_random_uuid(),
  fixture_id uuid not null references public.fixtures(id) on delete cascade,
  model_version_id uuid references public.model_versions(id),
  research jsonb not null,
  data_quality jsonb not null,
  expected_scores jsonb,
  explanation text not null,
  explanation_source text not null check (explanation_source in ('llm','template')),
  created_at timestamptz not null default now()
);
create index on public.prediction_analysis (fixture_id, created_at desc);

create table public.predictions (
  id uuid primary key default gen_random_uuid(),
  fixture_id uuid not null references public.fixtures(id) on delete restrict,
  sport_id uuid not null references public.sports(id),
  analysis_id uuid references public.prediction_analysis(id),
  model_version_id uuid references public.model_versions(id),
  market text not null,
  pick text not null,
  line numeric(6,2),
  side text,
  player_id uuid references public.players(id),
  label text not null,
  probability numeric(6,5) not null check (probability > 0 and probability < 1),
  raw_probability numeric(6,5) not null,
  push_probability numeric(6,5) not null default 0,
  fair_odds numeric(8,3) not null,
  odds_at_publish numeric(8,3),
  bookmaker_at_publish uuid references public.bookmakers(id),
  expected_value numeric(8,5),
  confidence text not null check (confidence in ('high','medium','low','unrated')),
  data_quality numeric(4,3) not null,
  rank_score numeric(6,5),
  status text not null default 'pending_review' check (status in ('pending_review','approved','published','rejected','superseded')),
  version int not null default 1,
  supersedes_id uuid references public.predictions(id),
  published_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index predictions_version_key on public.predictions (fixture_id, market, pick, coalesce(line, -999), coalesce(side, ''), coalesce(player_id, '00000000-0000-0000-0000-000000000000'), version);
create index on public.predictions (status, published_at desc);
create index on public.predictions (fixture_id);

create table public.prediction_selections (
  id uuid primary key default gen_random_uuid(),
  prediction_id uuid not null references public.predictions(id) on delete cascade,
  category text not null check (category in ('highest_probability','best_value','low_variance','medium_risk','higher_risk','goals','match_winner','player','todays_best')),
  rank int not null,
  selection_date date not null default current_date,
  unique (selection_date, category, prediction_id)
);
create index on public.prediction_selections (selection_date, category, rank);

create table public.prediction_results (
  prediction_id uuid primary key references public.predictions(id) on delete restrict,
  settlement text not null check (settlement in ('won','lost','void','unresolved')),
  result_source text not null,
  settled_at timestamptz not null default now(),
  notes text
);

-- ---------- Accumulators ----------
create table public.accumulators (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('daily','target','custom')),
  profile text check (profile in ('conservative','balanced','goals','mixed_sports','higher_odds')),
  owner_user_id uuid references public.users(id) on delete cascade,
  title text not null,
  target_odds numeric(8,2),
  combined_odds numeric(10,3),
  probability numeric(8,6) not null,
  independent_probability numeric(8,6) not null,
  expected_value numeric(8,5),
  data_quality numeric(4,3),
  correlations jsonb not null default '[]'::jsonb,
  research_summary text,
  status text not null default 'published' check (status in ('draft','published','settled')),
  for_date date,
  published_at timestamptz default now(),
  created_at timestamptz not null default now(),
  check ((kind = 'custom') = (owner_user_id is not null))
);
create unique index accumulators_daily_key on public.accumulators (for_date, profile) where kind = 'daily';
create index on public.accumulators (owner_user_id);

create table public.accumulator_selections (
  id uuid primary key default gen_random_uuid(),
  accumulator_id uuid not null references public.accumulators(id) on delete cascade,
  prediction_id uuid references public.predictions(id),
  fixture_id uuid not null references public.fixtures(id),
  market text not null, pick text not null, line numeric(6,2), side text,
  label text not null,
  odds numeric(8,3),
  bookmaker_id uuid references public.bookmakers(id),
  probability numeric(6,5) not null,
  position smallint not null
);
create index on public.accumulator_selections (accumulator_id);

create table public.accumulator_results (
  accumulator_id uuid primary key references public.accumulators(id) on delete cascade,
  settlement text not null check (settlement in ('won','lost','void','unresolved')),
  legs_won smallint not null default 0, legs_lost smallint not null default 0, legs_void smallint not null default 0,
  settled_odds numeric(10,3),
  settled_at timestamptz not null default now()
);

create table public.saved_predictions (
  user_id uuid not null references public.users(id) on delete cascade,
  prediction_id uuid not null references public.predictions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, prediction_id)
);

create table public.user_favourites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  entity_type text not null check (entity_type in ('sport','competition','team','player')),
  entity_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, entity_type, entity_id)
);

-- ---------- Advertising ----------
create table public.advertising_campaigns (
  id uuid primary key default gen_random_uuid(),
  advertiser text not null,
  name text not null,
  status text not null default 'draft' check (status in ('draft','active','paused','ended')),
  starts_at timestamptz,
  ends_at timestamptz,
  country_codes char(2)[] not null default '{}',
  notes text,
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create table public.advertisements (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.advertising_campaigns(id) on delete cascade,
  placement text not null check (placement in ('home_banner','featured_bookmaker','sponsored_card','sponsored_promotion','featured_competition','sponsored_content')),
  title text not null,
  body text,
  image_url text,
  destination_url text check (destination_url is null or destination_url ~ '^https://'),
  bookmaker_id uuid references public.bookmakers(id) on delete set null,
  competition_id uuid references public.competitions(id) on delete set null,
  country_codes char(2)[] not null default '{}',
  disclosure_label text not null default 'Sponsored',
  priority int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.advertisements (placement) where active;

create table public.ad_events (
  id bigint generated always as identity primary key,
  advertisement_id uuid not null references public.advertisements(id) on delete cascade,
  event text not null check (event in ('impression','click')),
  user_id uuid references public.users(id) on delete set null,
  country_code char(2),
  created_at timestamptz not null default now()
);
create index on public.ad_events (advertisement_id, event, created_at);

-- ---------- Notifications ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('daily_best','accumulators','upcoming','prediction_updates','team_news','odds_movements','results','promotions','sponsored','telegram','announcement')),
  title text not null check (length(title) <= 120),
  body text not null check (length(body) <= 500),
  data jsonb not null default '{}'::jsonb,
  audience jsonb not null default '{}'::jsonb,
  scheduled_at timestamptz,
  status text not null default 'draft' check (status in ('draft','scheduled','sending','sent','failed','cancelled')),
  sent_at timestamptz,
  recipients int not null default 0,
  error text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.notifications (status, scheduled_at);

create table public.user_notifications (
  notification_id uuid not null references public.notifications(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (notification_id, user_id)
);

-- ---------- Integrations, monitoring, admin ----------
create table public.api_integrations (
  key text primary key,
  kind text not null check (kind in ('sports','odds','llm','push','email','community')),
  name text not null,
  base_url text,
  enabled boolean not null default false,
  config jsonb not null default '{}'::jsonb,
  daily_request_limit int,
  last_success_at timestamptz,
  last_error_at timestamptz,
  last_error text
);

create table public.api_logs (
  id bigint generated always as identity primary key,
  integration_key text not null references public.api_integrations(key) on delete cascade,
  endpoint text not null,
  status_code int,
  ok boolean not null,
  duration_ms int,
  error text,
  created_at timestamptz not null default now()
);
create index on public.api_logs (integration_key, created_at desc);

create table public.job_runs (
  id bigint generated always as identity primary key,
  job text not null,
  status text not null check (status in ('running','succeeded','failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  details jsonb not null default '{}'::jsonb
);
create index on public.job_runs (job, started_at desc);

create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','admin','editor','analyst')),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create table public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index on public.admin_audit_logs (entity_type, entity_id, created_at desc);
