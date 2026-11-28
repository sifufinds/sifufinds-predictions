-- Reference configuration required in every environment. No fixtures, odds or predictions are seeded.
insert into public.sports (key, name, model_type, has_draw, active, sort_order, icon) values
  ('football','Football','goals',true,true,10,'soccer'),
  ('basketball','Basketball','points',false,true,20,'basketball'),
  ('tennis','Tennis','sets',false,true,30,'tennis'),
  ('cricket','Cricket','elo',true,false,40,'cricket'),
  ('rugby_union','Rugby Union','points',true,false,50,'rugby'),
  ('rugby_league','Rugby League','points',true,false,55,'rugby'),
  ('american_football','American Football','points',false,false,60,'football'),
  ('baseball','Baseball','points',false,false,70,'baseball'),
  ('ice_hockey','Ice Hockey','goals',true,false,80,'hockey-puck'),
  ('volleyball','Volleyball','sets',false,false,90,'volleyball'),
  ('boxing','Boxing','elo',true,false,100,'boxing-glove'),
  ('mma','MMA','elo',false,false,110,'karate'),
  ('golf','Golf','none',false,false,120,'golf'),
  ('motorsport','Motorsport','none',false,false,130,'car-sports'),
  ('handball','Handball','points',true,false,140,'handball'),
  ('table_tennis','Table Tennis','sets',false,false,150,'table-tennis'),
  ('badminton','Badminton','sets',false,false,160,'badminton'),
  ('esports','Esports','elo',false,false,170,'gamepad-variant')
on conflict (key) do nothing;

insert into public.app_settings (key, value, is_public, description) values
  ('telegram_url', '"https://t.me/sifufinds"', true, 'Official SifuFinds Telegram community'),
  ('website_url', '"https://sifufinds.com"', true, 'Brand website'),
  ('support_email', '"help@sifufinds.com"', true, 'Support contact shown in the app'),
  ('terms_version', '"2026-11-28"', true, 'Current terms/privacy version users must accept'),
  ('min_age_default', '18', true, 'Minimum age where no country rule exists'),
  ('staking_method', '"Flat 1 unit per published selection at the odds recorded at publication. Voids return the stake. Selections without odds at publication are excluded from ROI."', true, 'Shown on the performance page'),
  ('rg_message', '"18+ only. Predictions are statistical estimates, not guarantees. Gamble responsibly and only with money you can afford to lose."', true, 'Responsible gambling footer'),
  ('rg_resources', '[{"name":"BeGambleAware","url":"https://www.begambleaware.org"},{"name":"Gamblers Anonymous","url":"https://www.gamblersanonymous.org"},{"name":"GamCare","url":"https://www.gamcare.org.uk"}]', true, 'Global support links'),
  ('auto_publish', 'false', false, 'Publish model predictions automatically (otherwise admin approval required)'),
  ('min_data_quality', '0.5', false, 'Minimum data-quality score for a prediction to be generated'),
  ('min_confidence_to_publish', '"low"', false, 'Lowest confidence category that may be published'),
  ('value_min_edge', '0.03', false, 'Minimum EV for the Best Value category'),
  ('notification_daily_cap', '3', false, 'Maximum push notifications per user per day (excluding results the user opted into)'),
  ('odds_stale_after_minutes', '30', true, 'Odds older than this are shown as stale'),
  ('llm_explanations', '{"enabled": true, "provider": "groq", "model": "llama-3.3-70b-versatile"}', false, 'LLM rewriting of deterministic explanations; template used on failure'),
  ('maintenance_mode', 'false', true, 'Show maintenance screen in the app')
on conflict (key) do nothing;

insert into public.api_integrations (key, kind, name, base_url, enabled, daily_request_limit, config) values
  ('api_football','sports','API-Football (API-SPORTS)','https://v3.football.api-sports.io',false,100,'{"secret":"API_FOOTBALL_KEY","leagues":[]}'),
  ('api_basketball','sports','API-Basketball (API-SPORTS)','https://v1.basketball.api-sports.io',false,100,'{"secret":"API_SPORTS_KEY"}'),
  ('the_odds_api','odds','The Odds API','https://api.the-odds-api.com/v4',false,null,'{"secret":"THE_ODDS_API_KEY","regions":"uk,eu","markets":"h2h,totals,spreads","monthly_credits":500}'),
  ('groq','llm','Groq','https://api.groq.com/openai/v1',false,null,'{"secret":"GROQ_API_KEY"}'),
  ('expo_push','push','Expo Push','https://exp.host/--/api/v2/push/send',true,null,'{"secret":"EXPO_ACCESS_TOKEN","optional_secret":true}'),
  ('telegram','community','Telegram','https://t.me/sifufinds',true,null,'{}')
on conflict (key) do nothing;

