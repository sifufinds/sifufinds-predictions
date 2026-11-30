-- Keyless ESPN data feed (fixtures, results, statistics, displayed sportsbook prices) and contact details for promotions.
insert into public.api_integrations (key, kind, name, base_url, enabled, daily_request_limit, config) values
  ('espn', 'sports', 'ESPN public feed (no key)', 'https://site.api.espn.com/apis/site/v2/sports/soccer', true, null,
   '{"leagues":[{"league":"eng.1"},{"league":"eng.2"},{"league":"esp.1"},{"league":"ita.1"},{"league":"ger.1"},{"league":"fra.1"},{"league":"ned.1"},{"league":"por.1"},{"league":"sco.1"},{"league":"tur.1"},{"league":"uefa.champions"},{"league":"uefa.europa"},{"league":"uefa.europa.conf"},{"league":"rsa.1"},{"league":"caf.champions"},{"league":"usa.1"},{"league":"bra.1"}]}')
on conflict (key) do nothing;

alter table public.user_profiles
  add column phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  add column telegram_username text check (telegram_username ~ '^[A-Za-z][A-Za-z0-9_]{4,31}$'),
  add column marketing_consent_at timestamptz;
update public.user_profiles set marketing_consent_at = updated_at where marketing_consent;

-- Records when promotional consent was given; cleared when withdrawn.
create or replace function public.stamp_marketing_consent() returns trigger language plpgsql as $$
begin
  if not new.marketing_consent then new.marketing_consent_at := null;
  elsif tg_op = 'INSERT' or not old.marketing_consent then new.marketing_consent_at := now();
  end if;
  return new;
end $$;
create trigger user_profiles_marketing_consent before insert or update of marketing_consent on public.user_profiles
  for each row execute function public.stamp_marketing_consent();

-- App sign-ups must supply a mobile number; Telegram username is optional.
create or replace function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.users (id, email, email_verified_at) values (new.id, new.email, new.email_confirmed_at);
  if m ? 'first_name' and m ? 'date_of_birth' then
    if coalesce((m->>'terms_accepted')::boolean, false) is not true then
      raise exception 'Terms and privacy policy must be accepted';
    end if;
    if nullif(m->>'phone', '') is null then
      raise exception 'Mobile number is required';
    end if;
    insert into public.user_profiles (user_id, first_name, last_name, country_code, date_of_birth, terms_version, terms_accepted_at, privacy_accepted_at,
                                      marketing_consent, phone_e164, telegram_username)
    values (new.id, m->>'first_name', coalesce(m->>'last_name', ''), upper(nullif(m->>'country_code', '')), (m->>'date_of_birth')::date,
            coalesce(m->>'terms_version', '1'), now(), now(), coalesce((m->>'marketing_consent')::boolean, false),
            m->>'phone', nullif(ltrim(m->>'telegram_username', '@'), ''));
  end if;
  insert into public.user_preferences (user_id, notify_promotions) values (new.id, coalesce((m->>'marketing_consent')::boolean, false));
  return new;
end $$;
