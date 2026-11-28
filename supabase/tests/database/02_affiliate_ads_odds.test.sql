begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into public.countries (code, name, gambling_status) values ('XX', 'Prohibitedland', 'prohibited'), ('YY', 'Otherland', 'allowed');
insert into public.bookmakers (id, slug, name, website_url) values ('eeeeeeee-0000-0000-0000-000000000001', 'testbook', 'TestBook', 'https://testbook.example');
insert into public.bookmaker_countries (bookmaker_id, country_code) values ('eeeeeeee-0000-0000-0000-000000000001','KE'), ('eeeeeeee-0000-0000-0000-000000000001','XX');
insert into public.affiliate_links (bookmaker_id, country_code, url) values
  ('eeeeeeee-0000-0000-0000-000000000001', null, 'https://aff.example/global'),
  ('eeeeeeee-0000-0000-0000-000000000001', 'KE', 'https://aff.example/ke');

select is((select url from public.resolve_affiliate_link('eeeeeeee-0000-0000-0000-000000000001', 'KE')), 'https://aff.example/ke', 'country-specific link preferred');
select is((select count(*)::int from public.resolve_affiliate_link('eeeeeeee-0000-0000-0000-000000000001', 'YY')), 0, 'no link where bookmaker is not available');
select is((select count(*)::int from public.resolve_affiliate_link('eeeeeeee-0000-0000-0000-000000000001', 'XX')), 0, 'no link in prohibited country');
select ok(exists (select 1 from public.bookmakers_for_country('KE') where slug = 'testbook'), 'bookmaker listed in available country');
select ok(not exists (select 1 from public.bookmakers_for_country('XX')), 'no bookmakers listed in prohibited country');
select throws_ok($$insert into public.affiliate_links (bookmaker_id, url) values ('eeeeeeee-0000-0000-0000-000000000001', 'http://insecure.example')$$, '23514', null, 'affiliate links must be https');

insert into public.advertising_campaigns (id, advertiser, name, status, country_codes) values ('ffffffff-0000-0000-0000-000000000001', 'Adv', 'KE campaign', 'active', '{KE}');
insert into public.advertisements (campaign_id, placement, title) values ('ffffffff-0000-0000-0000-000000000001', 'home_banner', 'Banner');
select is((select disclosure_label from public.active_ads('home_banner', 'KE')), 'Sponsored', 'ads carry a sponsored label');
select is((select count(*)::int from public.active_ads('home_banner', 'NG')), 0, 'ads respect campaign country targeting');

insert into public.competitions (id, sport_id, name) select 'aaaaaaaa-0000-0000-0000-000000000009', id, 'L' from public.sports where key = 'football';
insert into public.teams (id, sport_id, name) select 'bbbbbbbb-0000-0000-0000-000000000009', id, 'A' from public.sports where key = 'football';
insert into public.teams (id, sport_id, name) select 'bbbbbbbb-0000-0000-0000-00000000000a', id, 'B' from public.sports where key = 'football';
insert into public.fixtures (id, sport_id, competition_id, home_team_id, away_team_id, kickoff_at, provider, provider_id)
select 'cccccccc-0000-0000-0000-000000000009', id, 'aaaaaaaa-0000-0000-0000-000000000009', 'bbbbbbbb-0000-0000-0000-000000000009', 'bbbbbbbb-0000-0000-0000-00000000000a', now() + interval '1 day', 'test', '9' from public.sports where key = 'football';
insert into public.bookmaker_odds (fixture_id, bookmaker_id, market, pick, odds, provider) values ('cccccccc-0000-0000-0000-000000000009','eeeeeeee-0000-0000-0000-000000000001','1X2','home',2.10,'test');
update public.bookmaker_odds set odds = 2.05 where fixture_id = 'cccccccc-0000-0000-0000-000000000009';
select is((select count(*)::int from public.odds_history where fixture_id = 'cccccccc-0000-0000-0000-000000000009'), 2, 'odds movements recorded');
select throws_ok($$insert into public.bookmaker_odds (fixture_id, bookmaker_id, market, pick, odds, provider) values ('cccccccc-0000-0000-0000-000000000009','eeeeeeee-0000-0000-0000-000000000001','1X2','draw',1.0,'test')$$, '23514', null, 'odds must exceed 1.00');

select * from finish();
rollback;
