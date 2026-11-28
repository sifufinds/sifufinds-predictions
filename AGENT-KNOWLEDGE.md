# Agent Knowledge — SifuFinds Sports Predictions

Read before significant work; append dated, specific learnings after. Categories: Errors to Never Repeat · Code Patterns.

## Errors to Never Repeat

- **2026-11-28 — `revoke ... from anon, authenticated` does nothing on its own.** Postgres grants EXECUTE on new functions to `PUBLIC`, and anon/authenticated inherit it. Revoke from `public` too (migration `20261128000010` runs `revoke execute on all functions in schema public from public`). Any function created *after* that still gets the PUBLIC grant: add `revoke ... from public, anon` next to it. Check with `has_function_privilege('anon', 'public.fn(args)', 'execute')`.
- **2026-11-28 — Ignored child-insert errors leave empty parents.** `accumulator_selections` insert errors were dropped, leaving accumulators with no legs. Check `legErr`, delete the parent, rethrow. The E2E test asserts every generated accumulator has ≥2 legs.
- **2026-11-28 — Settlement batch starvation.** Fetching N rows then filtering already-settled ones in JS means old settled rows fill the batch forever. Filter in PostgREST with an anti-join: `.is('prediction_results', null)` on the embedded one-to-one relation.
- **2026-11-28 — Superseded predictions must still settle.** A correction marks the original `superseded`; accumulators may contain it. Settle by `published_at is not null`, not `status = 'published'`.
- **2026-11-28 — Secrets in URLs leak into `api_logs`.** `loggedFetch` logs the URL path; Telegram puts the bot token in the path. Pass an explicit redacted endpoint label.
- **2026-11-28 — pg_cron calls have no JWT.** The Edge gateway rejects them when `verify_jwt` is on. Job functions set `verify_jwt = false` in `supabase/config.toml` and authenticate in `requireJobAuth` (cron secret, service role or admin JWT).
- **2026-11-28 — Never trust request country headers** (`cf-ipcountry`, `x-country-code`) for gambling eligibility. Affiliate redirect and ads use the verified profile country only.
- **2026-11-28 — Admin column names must match the schema.** Result tables use `settlement`, not `outcome`; Odds API credits are `remaining_credits`. Run the admin page smoke after query changes.
- **2026-11-28 — `pkill -f "next build"` kills the shell running it** (the pattern matches its own command line). Run the build in a separate command.

## Code Patterns

- **Eligibility = `public.is_active_user()`**: active status + verified email + a `user_profiles` row (age and terms are enforced when the profile is written). Edge Functions call it through `requireVerifiedUser`.
- **Admin dashboard (apps/admin)**: Supabase SSR cookies + middleware; queries run with the admin's JWT so RLS and `is_admin()` stay authoritative. No service-role key in the admin. Server actions go through `run(path, roles, fn)` in `lib/admin.ts`. Provider secrets live in Supabase secrets; integration config JSON rejects secret-looking keys.
- **Push tokens**: register via `register_push_token` RPC (moves the token to the current account); `signOut()` in `apps/mobile/src/lib/push.ts` deletes the device token first.
- **Local setup**: `scripts/create-admin.ts <email> <role> [password]` grants an admin role. `E2E_KEEP=1 deno run -A --node-modules-dir=none scripts/e2e-local.ts` leaves labelled synthetic `e2e_test` rows for local UI checks (never production).

## 2026-11-28 — Review round 2 learnings
- Never let admin-editable config pick an env-var name or an unvalidated provider URL: a WRITE_ROLES admin could point `config.secret` at SUPABASE_SERVICE_ROLE_KEY and `base_url` at their own host. Fix: fixed env names per provider + `providerBase(url, hosts)` (HTTPS + host allowlist) in `_shared/http.ts`.
- `is_admin()`/`admin_role()` must join `public.users` and require `status='active'`; `requireAdmin` checks the same, otherwise suspending an admin does nothing.
- Profile `country_code` drives gambling eligibility: `user_profiles_country_lock` trigger blocks non-admin changes once set.
- Prediction versioning: look up the latest row of ANY status (the unique index counts rejected/superseded); only pending/approved rows are updated in place.
- Job claim pattern: `update(...).eq('status','scheduled').select('id')` and skip when nothing was claimed, so overlapping manual/cron runs never double-send.
- Scripts take passwords from env vars (ADMIN_PASSWORD), never argv.

### 2026-11-28 — Email confirmation callback
- `apps/mobile/src/app/auth/callback.tsx` must never `setSession` from tokens in an incoming link (an unsolicited link would silently switch the signed-in account). The link already confirmed the email server-side; show "confirmed" or the link's `error_description`, then send the user to sign-in. Sign-in offers `supabase.auth.resend({type:'signup'})` when the error is "Email not confirmed".
