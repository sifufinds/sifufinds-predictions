// End-to-end check of the Edge Function pipeline against a LOCAL Supabase stack only.
// Creates clearly-labelled synthetic test rows under provider 'e2e_test', exercises ingest -> predictions ->
// accumulators -> affiliate redirect -> settlement, then deletes everything it created.
// Run: deno run -A scripts/e2e-local.ts   (requires `supabase start` and `supabase functions serve`; E2E_KEEP=1 skips the final purge)
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const URL_ = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:54321';
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
if (!URL_.includes('127.0.0.1') && !URL_.includes('localhost')) throw new Error('e2e-local only runs against a local stack');
const db = createClient(URL_, KEY, { auth: { persistSession: false } });
const P = 'e2e_test';
const fn = async (name: string, body: unknown = {}, method = 'POST', headers: Record<string, string> = {}) => {
  const r = await fetch(`${URL_}/functions/v1/${name}`, { method, redirect: 'manual', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...headers }, body: method === 'POST' ? JSON.stringify(body) : undefined });
  return { status: r.status, location: r.headers.get('location'), body: r.status === 302 ? null : await r.json() };
};
const check = (cond: unknown, msg: string) => { if (!cond) throw new Error(`FAIL: ${msg}`); console.log(`ok - ${msg}`); };

let seed = 42;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const poisson = (l: number) => { let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= rnd(); } while (p > L); return k - 1; };

const teams = ['E2E Alpha', 'E2E Bravo', 'E2E Charlie', 'E2E Delta', 'E2E Echo', 'E2E Foxtrot'];
const strength = [1.9, 1.6, 1.3, 1.1, 0.9, 0.7];
const comp = { providerId: 'e2e-league', name: 'E2E Test League', country: 'Test', season: '2026', logo: null };
const team = (i: number) => ({ providerId: `e2e-t${i}`, name: teams[i], logo: null });
const rows: unknown[] = [];
let n = 0;
const start = Date.now() - 120 * 86_400_000;
for (let r = 0; r < 2; r++) for (let h = 0; h < 6; h++) for (let a = 0; a < 6; a++) if (h !== a) {
  rows.push({ providerId: `e2e-f${n}`, kickoff: new Date(start + n * 1.8 * 86_400_000).toISOString(), venue: null, status: 'finished', elapsed: 90,
    homeScore: poisson(strength[h]! * 1.1 / strength[a]! * 0.9), awayScore: poisson(strength[a]! / strength[h]! * 0.9), htHome: null, htAway: null,
    competition: comp, home: team(h), away: team(a) });
  n++;
}
const kickoff = new Date(Date.now() + 30 * 3600_000).toISOString();
rows.push({ providerId: 'e2e-up1', kickoff, venue: null, status: 'scheduled', elapsed: null, homeScore: null, awayScore: null, competition: comp, home: team(0), away: team(5) });
rows.push({ providerId: 'e2e-up2', kickoff, venue: null, status: 'scheduled', elapsed: null, homeScore: null, awayScore: null, competition: comp, home: team(1), away: team(4) });

// Published predictions are immutable by design, so test rows are purged with triggers disabled (local DB only).
async function cleanup() {
  const sql = `set session_replication_role = replica;
    delete from public.accumulators where id in (select accumulator_id from public.accumulator_selections s join public.fixtures f on f.id = s.fixture_id where f.provider = '${P}');
    delete from public.prediction_results where prediction_id in (select p.id from public.predictions p join public.fixtures f on f.id = p.fixture_id where f.provider = '${P}');
    delete from public.prediction_selections where prediction_id in (select p.id from public.predictions p join public.fixtures f on f.id = p.fixture_id where f.provider = '${P}');
    delete from public.predictions where fixture_id in (select id from public.fixtures where provider = '${P}');
    delete from public.prediction_analysis where fixture_id in (select id from public.fixtures where provider = '${P}');
    delete from public.fixtures where provider = '${P}';
    delete from public.competitions where provider_refs ? '${P}';
    delete from public.teams where provider_refs ? '${P}';
    delete from public.affiliate_clicks where campaign = 'e2e';
    delete from public.bookmakers where slug like 'e2e-test-%';
    delete from public.notifications where title like 'E2E %';
    delete from auth.users where email like 'e2e-%@example.test';`;
  const out = await new Deno.Command('docker', { args: ['exec', '-i', Deno.env.get('SUPABASE_DB_CONTAINER') ?? 'supabase_db_sifufinds-predictions', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', '-c', sql] }).output();
  if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
}

try {
  await cleanup();
  const { data: ing, error } = await db.rpc('ingest_fixtures', { p_provider: P, p_sport: 'football', p_rows: rows });
  check(!error && ing === rows.length, `ingested ${rows.length} provider-shaped fixtures`);
  const { data: up } = await db.from('fixtures').select('id, provider_id').eq('provider', P).in('provider_id', ['e2e-up1', 'e2e-up2']);
  const fx1 = up!.find((f) => f.provider_id === 'e2e-up1')!.id, fx2 = up!.find((f) => f.provider_id === 'e2e-up2')!.id;
  const book = (key: string, h: number, d: number, a: number, over: number) => ({ bookmakerKey: key, bookmakerName: key.toUpperCase(), updatedAt: new Date().toISOString(), outcomes: [
    { market: '1X2', pick: 'home', line: null, side: null, odds: h }, { market: '1X2', pick: 'draw', line: null, side: null, odds: d }, { market: '1X2', pick: 'away', line: null, side: null, odds: a },
    { market: 'OU', pick: 'over', line: 2.5, side: null, odds: over }, { market: 'OU', pick: 'under', line: 2.5, side: null, odds: 1.95 } ] });
  for (const f of [fx1, fx2]) {
    const { data: c } = await db.rpc('ingest_odds', { p_provider: P, p_fixture: f, p_books: [book('e2e-book-a', 1.55, 4.2, 6.0, 1.9), book('e2e-book-b', 1.6, 4.0, 5.5, 1.85)] });
    check(c === 10, 'ingested 10 odds rows per fixture');
  }
  const { data: sus } = await db.rpc('ingest_odds', { p_provider: P, p_fixture: fx1, p_books: [{ ...book('e2e-book-a', 1.57, 4.2, 6.0, 1.9), outcomes: book('e2e-book-a', 1.57, 4.2, 6.0, 1.9).outcomes.slice(0, 3) }] });
  const { count: suspended } = await db.from('bookmaker_odds').select('id', { count: 'exact', head: true }).eq('fixture_id', fx1).eq('status', 'suspended');
  check(sus === 3 && suspended === 2, 'prices missing from a provider update are suspended, not deleted');
  const { count: hist } = await db.from('odds_history').select('id', { count: 'exact', head: true }).eq('fixture_id', fx1);
  check((hist ?? 0) > 10, 'odds movement history recorded');
  await db.rpc('ingest_odds', { p_provider: P, p_fixture: fx1, p_books: [book('e2e-book-a', 1.55, 4.2, 6.0, 1.9)] });

  const unauth = await fetch(`${URL_}/functions/v1/generate-predictions`, { method: 'POST', body: '{}' });
  check(unauth.status === 401, 'job endpoints reject unauthenticated callers');
  await unauth.body?.cancel();

  const gen = await fn('generate-predictions', { days: 3 });
  check(gen.status === 200 && gen.body.analysed >= 2 && gen.body.predictions > 0, `generate-predictions analysed ${gen.body.analysed} fixtures, ${gen.body.predictions} predictions`);
  const { data: preds } = await db.from('predictions').select('id, market, pick, line, probability, fair_odds, odds_at_publish, expected_value, status, label').in('fixture_id', [fx1, fx2]);
  check(preds!.every((p) => p.status === 'pending_review'), 'predictions await admin review when auto-publish is off');
  const home = preds!.find((p) => p.market === '1X2' && p.pick === 'home' && p.label.includes('Alpha'));
  check(home && Number(home.probability) > 0.5 && Number(home.odds_at_publish) === 1.6, `strongest side favoured (p=${home?.probability}, best odds ${home?.odds_at_publish})`);
  check(preds!.every((p) => p.odds_at_publish == null ? p.expected_value == null : Math.abs(Number(p.expected_value) - (Number(p.probability) * Number(p.odds_at_publish) - 1)) < 0.02 || p.market === 'AH'), 'EV only where real odds exist');
  const { data: an } = await db.from('prediction_analysis').select('explanation, explanation_source').eq('fixture_id', fx1).limit(1).single();
  check(an!.explanation_source === 'template' && an!.explanation.includes('not guarantees'), 'deterministic explanation used when LLM disabled');

  const rejected = preds!.filter((p) => p.id !== home!.id).at(-1)!;
  await db.from('predictions').update({ status: 'rejected' }).eq('id', rejected.id);
  await db.from('predictions').update({ status: 'published' }).in('id', preds!.filter((p) => p.id !== rejected.id).map((p) => p.id));
  const { error: immut } = await db.from('predictions').update({ probability: 0.99 }).eq('id', home!.id);
  check(immut, 'published predictions are immutable');

  const gen2 = await fn('generate-predictions', { days: 3 });
  const { count: accas } = await db.from('accumulators').select('id', { count: 'exact', head: true }).eq('for_date', new Date().toISOString().slice(0, 10));
  const { data: live } = await db.from('predictions').select('fixture_id, market, pick, line, side').eq('status', 'published');
  const keys = (live ?? []).map((p) => [p.fixture_id, p.market, p.pick, p.line, p.side].join('|'));
  check(new Set(keys).size === keys.length, 'at most one published version per selection');
  check(gen2.status === 200 && gen2.body.categories > 0 && (accas ?? 0) > 0 && gen2.body.accumulators === accas, `daily selections ${gen2.body.categories}, accumulators ${gen2.body.accumulators}`);

  const { data: bk } = await db.from('bookmakers').select('id, affiliate_links!inner(country_code)').eq('active', true).limit(1).single();
  const cc = (bk as any).affiliate_links[0].country_code;
  const { data: legless } = await db.from('accumulators').select('id, accumulator_selections(id)').eq('for_date', new Date().toISOString().slice(0, 10));
  check(legless!.every((a) => a.accumulator_selections.length >= 2), 'every generated accumulator has its legs stored');
  const anon = await fn(`affiliate-redirect?bookmaker=${bk!.id}&campaign=e2e`, null, 'GET', { Authorization: '', 'cf-ipcountry': cc, 'x-country-code': cc });
  check(anon.status === 401, 'anonymous redirect rejected; request country headers are not trusted');
  const { data: avail } = await db.from('bookmaker_countries').select('country_code').eq('bookmaker_id', bk!.id);
  const { data: allCc } = await db.from('countries').select('code');
  const other = allCc!.map((c) => c.code).find((c) => !avail!.some((a) => a.country_code === c))!;
  const tokenFor = async (country: string) => {
    const email = `e2e-${country.toLowerCase()}-${Date.now()}@example.test`;
    await db.auth.admin.createUser({ email, password: 'e2e-Passw0rd', email_confirm: true,
      user_metadata: { first_name: 'E2E', last_name: 'Click', date_of_birth: '1990-01-01', country_code: country, terms_accepted: true, phone: '+2348000000001' } });
    const c = createClient(URL_, KEY, { auth: { persistSession: false } });
    return (await c.auth.signInWithPassword({ email, password: 'e2e-Passw0rd' })).data.session!.access_token;
  };
  const ccToken = await tokenFor(cc);
  const asUser = createClient(URL_, KEY, { global: { headers: { Authorization: `Bearer ${ccToken}` } }, auth: { persistSession: false } });
  const { data: me } = await asUser.auth.getUser(ccToken);
  const { error: lockErr } = await asUser.from('user_profiles').update({ country_code: other }).eq('user_id', me.user!.id);
  check(lockErr?.message.includes('Country cannot be changed'), 'users cannot change their eligibility country');
  const red = await fn('affiliate-redirect', { bookmaker: bk!.id, source: 'prediction', campaign: 'e2e', platform: 'web' }, 'POST', { Authorization: `Bearer ${ccToken}` });
  check(red.status === 200 && red.body.url?.startsWith('https://'), `affiliate redirect for profile country ${cc} -> HTTPS`);
  const { count: clicks } = await db.from('affiliate_clicks').select('id', { count: 'exact', head: true }).eq('campaign', 'e2e');
  check(clicks === 1, 'affiliate click recorded');
  const blocked = await fn('affiliate-redirect', { bookmaker: bk!.id, campaign: 'e2e' }, 'POST', { Authorization: `Bearer ${await tokenFor(other)}` });
  check(blocked.status === 404, `bookmaker hidden in ${other} (no availability)`);
  const { data: noProf } = await db.auth.admin.createUser({ email: `e2e-noprofile-${Date.now()}@example.test`, password: 'e2e-Passw0rd', email_confirm: true });
  const { data: isActive } = await createClient(URL_, KEY, { auth: { persistSession: false } }).auth.signInWithPassword({ email: noProf.user!.email!, password: 'e2e-Passw0rd' })
    .then(async (s) => createClient(URL_, KEY, { global: { headers: { Authorization: `Bearer ${s.data.session!.access_token}` } }, auth: { persistSession: false } }).rpc('is_active_user'));
  check(isActive === false, 'verified account without age/terms profile is not eligible');

  await db.from('fixtures').update({ status: 'finished', home_score: 3, away_score: 0 }).eq('id', fx1);
  await db.from('fixtures').update({ status: 'cancelled' }).eq('id', fx2);
  const old = preds!.find((p) => p.id !== home!.id && p.id !== rejected.id)!;
  await db.from('predictions').update({ status: 'superseded' }).eq('id', old.id);
  const st = await fn('settle-results');
  check(st.status === 200, `settle-results won=${st.body.won} lost=${st.body.lost} void=${st.body.void}`);
  const { data: res } = await db.from('prediction_results').select('settlement, prediction_id').eq('prediction_id', home!.id).single();
  check(res!.settlement === 'won', 'home win settled as won');
  const { data: oldRes } = await db.from('prediction_results').select('settlement').eq('prediction_id', old.id).maybeSingle();
  check(oldRes, 'superseded (previously published) prediction is still settled');
  const { data: voids } = await db.from('prediction_results').select('settlement, predictions!inner(fixture_id)').eq('predictions.fixture_id', fx2);
  check(voids!.length > 0 && voids!.every((v) => v.settlement === 'void'), 'cancelled fixture predictions voided');
  const { data: nu, error: nuErr } = await db.auth.admin.createUser({
    email: `e2e-${Date.now()}@example.test`, password: 'e2e-Passw0rd', email_confirm: true,
    user_metadata: { first_name: 'E2E', last_name: 'User', date_of_birth: '1990-01-01', country_code: 'NG', terms_accepted: true, phone: '+2348000000002' },
  });
  check(!nuErr && nu.user, 'verified test user created with profile metadata');
  const { data: note } = await db.from('notifications').insert({ category: 'announcement', title: 'E2E notice', body: 'E2E body', audience: { countries: ['NG'], user_ids: [nu.user!.id] }, status: 'scheduled', scheduled_at: new Date().toISOString() }).select('id').single();
  const sn = await fn('send-notifications');
  check(sn.status === 200, `send-notifications sent=${sn.body.sent}`);
  const { data: sentNote } = await db.from('notifications').select('status, recipients, error').eq('id', note!.id).single();
  check(sentNote!.status === 'sent' && sentNote!.recipients === 1, `country-targeted notification delivered to 1 recipient (${sentNote!.status}${sentNote!.error ? `: ${sentNote!.error}` : ''})`);

  // Offers reach only users who ticked the marketing opt-in, even when an admin targets them directly.
  await db.from('user_preferences').update({ notify_promotions: true }).eq('user_id', nu.user!.id);
  await db.from('user_profiles').update({ marketing_consent: false }).eq('user_id', nu.user!.id);
  const promo = async () => {
    const { data: n } = await db.from('notifications').insert({ category: 'promotions', title: 'E2E offer', body: 'E2E body', audience: { user_ids: [nu.user!.id] }, status: 'scheduled', scheduled_at: new Date().toISOString() }).select('id').single();
    await fn('send-notifications');
    return (await db.from('notifications').select('recipients').eq('id', n!.id).single()).data!.recipients;
  };
  check(await promo() === 0, 'promotion skipped for user without marketing consent');
  await db.from('user_profiles').update({ marketing_consent: true }).eq('user_id', nu.user!.id);
  check(await promo() === 1, 'promotion delivered once user opts in');
  console.log('\nE2E PASSED');
} finally {
  // E2E_KEEP=1 leaves the labelled synthetic rows in place for local admin/mobile UI checks.
  if (Deno.env.get('E2E_KEEP') !== '1') await cleanup();
}
