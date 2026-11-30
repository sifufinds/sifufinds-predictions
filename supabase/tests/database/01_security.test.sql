begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

-- Fixtures for the test (rolled back).
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
 ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','verified@test.dev','x', now(),
  '{"first_name":"Ada","phone":"+254700000001","last_name":"Lovelace","country_code":"KE","date_of_birth":"1990-01-01","terms_accepted":true}', now(), now()),
 ('22222222-2222-2222-2222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','unverified@test.dev','x', null,
  '{"first_name":"Bob","phone":"+234800000002","last_name":"Smith","country_code":"NG","date_of_birth":"1990-01-01","terms_accepted":true}', now(), now()),
 ('33333333-3333-3333-3333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','admin@test.dev','x', now(),
  '{"first_name":"Ad","phone":"+233200000003","last_name":"Min","country_code":"GH","date_of_birth":"1980-01-01","terms_accepted":true}', now(), now());
insert into public.admin_users (user_id, role) values ('33333333-3333-3333-3333-333333333333','super_admin');

select is((select count(*)::int from public.user_profiles where user_id in ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','33333333-3333-3333-3333-333333333333')), 3, 'sign-up trigger creates profiles from metadata');
select is((select count(*)::int from public.user_preferences where user_id in ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','33333333-3333-3333-3333-333333333333')), 3, 'sign-up trigger creates preferences');
select ok((select email_verified_at is null from public.users where id = '22222222-2222-2222-2222-222222222222'), 'unverified user mirrored as unverified');

select throws_ok($$insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('44444444-4444-4444-4444-444444444444','00000000-0000-0000-0000-000000000000','authenticated','authenticated','minor@test.dev',
   '{"first_name":"Kid","phone":"+254700000004","last_name":"X","country_code":"KE","date_of_birth":"2015-01-01","terms_accepted":true}', now(), now())$$,
  'P0001', null, 'under-age sign-up rejected');
select throws_ok($$insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('55555555-5555-5555-5555-555555555555','00000000-0000-0000-0000-000000000000','authenticated','authenticated','noterms@test.dev',
   '{"first_name":"No","phone":"+254700000005","last_name":"Terms","country_code":"KE","date_of_birth":"1990-01-01","terms_accepted":false}', now(), now())$$,
  null, null, 'sign-up without terms acceptance rejected');

-- Sports data
insert into public.competitions (id, sport_id, name) select 'aaaaaaaa-0000-0000-0000-000000000001', id, 'Test League' from public.sports where key = 'football';
insert into public.teams (id, sport_id, name) select 'bbbbbbbb-0000-0000-0000-000000000001', id, 'Home FC' from public.sports where key = 'football';
insert into public.teams (id, sport_id, name) select 'bbbbbbbb-0000-0000-0000-000000000002', id, 'Away FC' from public.sports where key = 'football';
insert into public.fixtures (id, sport_id, competition_id, home_team_id, away_team_id, kickoff_at, provider, provider_id)
select 'cccccccc-0000-0000-0000-000000000001', id, 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', now() + interval '2 days', 'test', '1' from public.sports where key = 'football';
insert into public.fixtures (id, sport_id, competition_id, home_team_id, away_team_id, kickoff_at, provider, provider_id)
select 'cccccccc-0000-0000-0000-000000000002', id, 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', now() - interval '2 hours', 'test', '2' from public.sports where key = 'football';

insert into public.predictions (id, fixture_id, sport_id, market, pick, label, probability, raw_probability, fair_odds, confidence, data_quality, status)
select 'dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', id, '1X2', 'home', 'Home FC to win', 0.55, 0.56, 1.818, 'medium', 0.8, 'published' from public.sports where key = 'football';
insert into public.predictions (id, fixture_id, sport_id, market, pick, label, probability, raw_probability, fair_odds, confidence, data_quality, status)
select 'dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000001', id, 'BTTS', 'yes', 'BTTS Yes', 0.5, 0.5, 2.0, 'low', 0.8, 'pending_review' from public.sports where key = 'football';

select ok((select published_at is not null from public.predictions where id = 'dddddddd-0000-0000-0000-000000000001'), 'publish timestamp set by database');
select throws_ok($$insert into public.predictions (fixture_id, sport_id, market, pick, label, probability, raw_probability, fair_odds, confidence, data_quality, status)
  select 'cccccccc-0000-0000-0000-000000000002', id, '1X2', 'away', 'late', 0.3, 0.3, 3.3, 'low', 0.8, 'published' from public.sports where key = 'football'$$,
  null, 'Predictions must be published before the event starts', 'cannot publish after kickoff');
select throws_ok($$update public.predictions set probability = 0.9 where id = 'dddddddd-0000-0000-0000-000000000001'$$,
  null, 'Published predictions are immutable; publish a new version instead', 'published prediction immutable');
select throws_ok($$delete from public.predictions where id = 'dddddddd-0000-0000-0000-000000000001'$$,
  null, 'Published predictions cannot be deleted', 'published prediction cannot be deleted');
select lives_ok($$update public.predictions set status = 'superseded' where id = 'dddddddd-0000-0000-0000-000000000001'$$, 'published prediction can be superseded');
update public.predictions set status = 'published' where id = 'dddddddd-0000-0000-0000-000000000001';

-- Anonymous user
set local role anon;
select is((select count(*)::int from public.predictions where fixture_id = 'cccccccc-0000-0000-0000-000000000001'), 0, 'anon cannot read predictions');
select ok((select count(*) from public.sports) > 0, 'anon can read active sports');
select throws_ok($$select count(*) from public.affiliate_links$$, '42501', null, 'anon cannot read affiliate URLs');
reset role;

-- Unverified user
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is((select count(*)::int from public.predictions where fixture_id = 'cccccccc-0000-0000-0000-000000000001'), 0, 'unverified user cannot read predictions');
select throws_ok($$insert into public.saved_predictions (user_id, prediction_id) values ('22222222-2222-2222-2222-222222222222','dddddddd-0000-0000-0000-000000000001')$$,
  '42501', null, 'unverified user cannot save predictions');
reset role;

-- Verified user
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is((select count(*)::int from public.predictions where fixture_id = 'cccccccc-0000-0000-0000-000000000001'), 1, 'verified user sees only published predictions');
select is((select count(*)::int from public.user_profiles), 1, 'user sees only own profile');
select lives_ok($$insert into public.saved_predictions (user_id, prediction_id) values ('11111111-1111-1111-1111-111111111111','dddddddd-0000-0000-0000-000000000001')$$, 'verified user can save prediction');
select throws_ok($$insert into public.saved_predictions (user_id, prediction_id) values ('22222222-2222-2222-2222-222222222222','dddddddd-0000-0000-0000-000000000001')$$,
  '42501', null, 'user cannot write rows for another user');
select is((select count(*)::int from public.admin_audit_logs), 0, 'non-admin cannot read audit logs');
select throws_ok($$select public.admin_analytics(30)$$, null, 'forbidden', 'non-admin cannot read analytics');
select lives_ok($$update public.user_profiles set first_name = 'Ada2', telegram_username = 'ada_l' where user_id = '11111111-1111-1111-1111-111111111111'$$, 'user can edit name and contact details');
select throws_ok($$update public.user_profiles set date_of_birth = '1970-01-01' where user_id = '11111111-1111-1111-1111-111111111111'$$, 'P0001', null, 'user cannot change date of birth');
select throws_ok($$update public.user_profiles set terms_accepted_at = now() - interval '1 year' where user_id = '11111111-1111-1111-1111-111111111111'$$, 'P0001', null, 'user cannot rewrite terms acceptance');
select throws_ok($$update public.user_profiles set phone_e164 = null where user_id = '11111111-1111-1111-1111-111111111111'$$, '23514', null, 'user cannot remove mobile number');
select throws_ok($$update public.user_notifications set notification_id = gen_random_uuid() where user_id = '11111111-1111-1111-1111-111111111111'$$, '42501', null, 'user cannot repoint inbox rows');
select throws_ok($$insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('66666666-6666-6666-6666-666666666666','00000000-0000-0000-0000-000000000000','authenticated','authenticated','nophone@test.dev',
   '{"first_name":"No","last_name":"Phone","country_code":"KE","date_of_birth":"1990-01-01","terms_accepted":true}', now(), now())$$,
  null, null, 'sign-up without mobile number rejected');
reset role;

-- Admin
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is((select count(*)::int from public.predictions where fixture_id = 'cccccccc-0000-0000-0000-000000000001'), 2, 'admin sees pending predictions');
update public.sports set active = true where key = 'cricket';
select ok((select count(*) > 0 from public.admin_audit_logs where entity_type = 'sports' and action = 'update'), 'admin change written to audit log');
select ok((public.admin_analytics(30) ->> 'total_users')::int >= 3, 'admin analytics available');
reset role;

select * from finish();
rollback;
