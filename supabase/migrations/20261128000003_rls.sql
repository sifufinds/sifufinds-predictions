-- Row Level Security. Writes to sports/odds/predictions data happen through Edge Functions using the service role.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Public reference data (readable by anyone, managed by admins).
create policy countries_read on public.countries for select using (true);
create policy countries_admin on public.countries for all using (public.is_admin(array['super_admin','admin'])) with check (public.is_admin(array['super_admin','admin']));

create policy settings_read on public.app_settings for select using (is_public or public.is_admin());
create policy settings_admin on public.app_settings for all using (public.is_admin(array['super_admin','admin'])) with check (public.is_admin(array['super_admin','admin']));

create policy sports_read on public.sports for select using (active or public.is_admin());
create policy sports_admin on public.sports for all using (public.is_admin(array['super_admin','admin'])) with check (public.is_admin(array['super_admin','admin']));

create policy competitions_read on public.competitions for select using (true);
create policy competitions_admin on public.competitions for all using (public.is_admin(array['super_admin','admin','editor'])) with check (public.is_admin(array['super_admin','admin','editor']));

do $$
declare t text;
begin
  foreach t in array array['seasons','teams','players','fixtures','team_statistics','player_statistics','injuries','lineups','bookmaker_odds','odds_history'] loop
    execute format('create policy %I on public.%I for select using (true)', t || '_read', t);
    execute format('create policy %I on public.%I for all using (public.is_admin(array[''super_admin'',''admin''])) with check (public.is_admin(array[''super_admin'',''admin'']))', t || '_admin', t);
  end loop;
end $$;

-- Users: own rows only; admins can read/suspend.
create policy users_self on public.users for select using (id = auth.uid() or public.is_admin());
create policy users_admin on public.users for update using (public.is_admin(array['super_admin','admin'])) with check (public.is_admin(array['super_admin','admin']));

create policy profiles_self_read on public.user_profiles for select using (user_id = auth.uid() or public.is_admin());
create policy profiles_self_insert on public.user_profiles for insert with check (user_id = auth.uid());
create policy profiles_self_update on public.user_profiles for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy prefs_self on public.user_preferences for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy prefs_admin_read on public.user_preferences for select using (public.is_admin());

create policy activity_admin on public.user_activity for select using (public.is_admin());
create policy push_self on public.push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Bookmakers & offers: public when active.
create policy bookmakers_read on public.bookmakers for select using (active or public.is_admin());
create policy bookmakers_admin on public.bookmakers for all using (public.is_admin(array['super_admin','admin'])) with check (public.is_admin(array['super_admin','admin']));
create policy bkc_read on public.bookmaker_countries for select using (true);
create policy bkc_admin on public.bookmaker_countries for all using (public.is_admin(array['super_admin','admin'])) with check (public.is_admin(array['super_admin','admin']));
create policy offers_read on public.bookmaker_offers for select using ((active and (ends_at is null or ends_at > now())) or public.is_admin());
create policy offers_admin on public.bookmaker_offers for all using (public.is_admin(array['super_admin','admin','editor'])) with check (public.is_admin(array['super_admin','admin','editor']));
-- Affiliate URLs are never exposed directly; the redirect function resolves them server-side.
create policy aff_links_admin on public.affiliate_links for all using (public.is_admin(array['super_admin','admin'])) with check (public.is_admin(array['super_admin','admin']));
create policy aff_clicks_admin on public.affiliate_clicks for select using (public.is_admin());
create policy aff_conv_admin on public.affiliate_conversions for all using (public.is_admin(array['super_admin','admin'])) with check (public.is_admin(array['super_admin','admin']));

-- Models
create policy mv_read on public.model_versions for select using (true);
create policy mv_admin on public.model_versions for all using (public.is_admin(array['super_admin','admin'])) with check (public.is_admin(array['super_admin','admin']));
create policy mp_read on public.model_performance for select using (true);

-- Predictions: verified users see published/superseded; admins see everything.
create policy predictions_read on public.predictions for select
  using ((published_at is not null and public.is_active_user()) or public.is_admin());
create policy predictions_admin_update on public.predictions for update
  using (public.is_admin(array['super_admin','admin','editor'])) with check (public.is_admin(array['super_admin','admin','editor']));
create policy analysis_read on public.prediction_analysis for select
  using (public.is_admin() or (public.is_active_user() and exists (select 1 from public.predictions p where p.analysis_id = prediction_analysis.id and p.published_at is not null)));
create policy analysis_admin on public.prediction_analysis for update using (public.is_admin(array['super_admin','admin','editor'])) with check (public.is_admin(array['super_admin','admin','editor']));
create policy selections_read on public.prediction_selections for select using (public.is_active_user() or public.is_admin());
create policy selections_admin on public.prediction_selections for all using (public.is_admin(array['super_admin','admin','editor'])) with check (public.is_admin(array['super_admin','admin','editor']));
create policy results_read on public.prediction_results for select using (public.is_active_user() or public.is_admin());
create policy results_admin on public.prediction_results for all using (public.is_admin(array['super_admin','admin'])) with check (public.is_admin(array['super_admin','admin']));

-- Accumulators: platform accas visible to verified users; custom accas to owner.
create policy accas_read on public.accumulators for select
  using ((owner_user_id is null and status <> 'draft' and public.is_active_user()) or owner_user_id = auth.uid() or public.is_admin());
create policy accas_own_write on public.accumulators for insert with check (owner_user_id = auth.uid() and kind = 'custom' and public.is_active_user());
create policy accas_own_delete on public.accumulators for delete using (owner_user_id = auth.uid());
create policy accas_admin on public.accumulators for all using (public.is_admin(array['super_admin','admin','editor'])) with check (public.is_admin(array['super_admin','admin','editor']));
create policy acca_sel_read on public.accumulator_selections for select
  using (exists (select 1 from public.accumulators a where a.id = accumulator_id and ((a.owner_user_id is null and a.status <> 'draft' and public.is_active_user()) or a.owner_user_id = auth.uid() or public.is_admin())));
create policy acca_sel_own_write on public.accumulator_selections for insert
  with check (exists (select 1 from public.accumulators a where a.id = accumulator_id and a.owner_user_id = auth.uid()));
create policy acca_sel_admin on public.accumulator_selections for all using (public.is_admin(array['super_admin','admin','editor'])) with check (public.is_admin(array['super_admin','admin','editor']));
create policy acca_res_read on public.accumulator_results for select
  using (exists (select 1 from public.accumulators a where a.id = accumulator_id and (a.owner_user_id is null or a.owner_user_id = auth.uid())) or public.is_admin());

create policy saved_self on public.saved_predictions for all using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_active_user());
create policy favs_self on public.user_favourites for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Advertising (served through active_ads()).
create policy campaigns_admin on public.advertising_campaigns for all using (public.is_admin(array['super_admin','admin'])) with check (public.is_admin(array['super_admin','admin']));
create policy ads_admin on public.advertisements for all using (public.is_admin(array['super_admin','admin'])) with check (public.is_admin(array['super_admin','admin']));
create policy ad_events_admin on public.ad_events for select using (public.is_admin());

-- Notifications
create policy notifications_admin on public.notifications for all using (public.is_admin(array['super_admin','admin','editor'])) with check (public.is_admin(array['super_admin','admin','editor']));
create policy notifications_inbox on public.notifications for select using (exists (select 1 from public.user_notifications un where un.notification_id = id and un.user_id = auth.uid()));
create policy user_notifications_self on public.user_notifications for select using (user_id = auth.uid());
create policy user_notifications_read on public.user_notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Monitoring & admin
create policy integrations_admin_read on public.api_integrations for select using (public.is_admin());
create policy integrations_admin_write on public.api_integrations for update using (public.is_admin(array['super_admin','admin'])) with check (public.is_admin(array['super_admin','admin']));
create policy api_logs_admin on public.api_logs for select using (public.is_admin());
create policy job_runs_admin on public.job_runs for select using (public.is_admin());
create policy admin_users_read on public.admin_users for select using (user_id = auth.uid() or public.is_admin(array['super_admin']));
create policy admin_users_write on public.admin_users for all using (public.is_admin(array['super_admin'])) with check (public.is_admin(array['super_admin']));
create policy audit_admin on public.admin_audit_logs for select using (public.is_admin(array['super_admin','admin']));

-- Privileges: anon/authenticated never get access to these tables except through policies above.
revoke all on public.affiliate_links, public.affiliate_clicks, public.api_logs, public.admin_audit_logs from anon;
revoke execute on function public.admin_analytics(int) from anon;
revoke execute on function public.run_retention() from anon, authenticated;
revoke execute on function public.resolve_affiliate_link(uuid, char, text) from anon, authenticated;
