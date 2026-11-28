-- Scheduled provider sync, prediction, settlement and notification jobs.
-- Requires two Vault secrets set per environment (never committed):
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<random CRON_SECRET, same as the Edge Function secret>', 'cron_secret');
-- Until they exist the jobs are no-ops.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create or replace function public.invoke_edge_job(p_function text, p_body jsonb default '{}')
returns bigint language plpgsql security definer set search_path = public, extensions as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret');
begin
  if v_url is null or v_secret is null then return null; end if;
  if coalesce((select (value)::text = 'true' from public.app_settings where key = 'maintenance_mode'), false) then return null; end if;
  return net.http_post(
    url := v_url || '/functions/v1/' || p_function,
    body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    timeout_milliseconds := 150000);
end $$;
revoke all on function public.invoke_edge_job(text, jsonb) from public, anon, authenticated;

do $$
declare j record;
begin
  for j in select * from (values
    ('sync-fixtures-upcoming', '15 */6 * * *',  'sync-fixtures', '{"mode":"upcoming","days":7}'),
    ('sync-fixtures-live',     '*/2 * * * *',   'sync-fixtures', '{"mode":"live"}'),
    ('sync-fixtures-results',  '*/20 * * * *',  'sync-fixtures', '{"mode":"results"}'),
    ('sync-team-news',         '40 * * * *',    'sync-fixtures', '{"mode":"team_news","hours":24}'),
    ('sync-odds',              '5 */3 * * *',   'sync-odds', '{}'),
    ('generate-predictions',   '30 */3 * * *',  'generate-predictions', '{"days":3}'),
    ('settle-results',         '*/30 * * * *',  'settle-results', '{}'),
    ('send-notifications',     '* * * * *',     'send-notifications', '{}')
  ) as t(name, schedule, fn, body)
  loop
    perform cron.unschedule(j.name) where exists (select 1 from cron.job where jobname = j.name);
    perform cron.schedule(j.name, j.schedule, format('select public.invoke_edge_job(%L, %L::jsonb)', j.fn, j.body));
  end loop;
  perform cron.unschedule('retention') where exists (select 1 from cron.job where jobname = 'retention');
  perform cron.schedule('retention', '17 3 * * *', 'select public.run_retention()');
end $$;
