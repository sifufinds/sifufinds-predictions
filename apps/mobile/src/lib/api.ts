import { supabase, functionsUrl } from './supabase';
import { must } from './useQuery';

export const PREDICTION_SELECT = `id, fixture_id, market, pick, line, side, label, probability, fair_odds, odds_at_publish, expected_value, confidence, data_quality, status, version, published_at, analysis_id,
  sports(key, name), prediction_results(settlement, settled_at),
  fixtures(id, kickoff_at, status, home_score, away_score, elapsed_minutes, competitions(id, name, country_code),
    home:teams!fixtures_home_team_id_fkey(id, name, logo_url), away:teams!fixtures_away_team_id_fkey(id, name, logo_url)),
  bookmakers:bookmaker_at_publish(name, slug)`;

export interface Team { id: string; name: string; logo_url: string | null }
export interface FixtureRow { id: string; kickoff_at: string; status: string; home_score: number | null; away_score: number | null; elapsed_minutes: number | null; competitions: { id: string; name: string; country_code: string | null } | null; home: Team; away: Team }
export interface Prediction {
  id: string; fixture_id: string; market: string; pick: string; line: number | null; side: string | null; label: string; probability: number; fair_odds: number;
  odds_at_publish: number | null; expected_value: number | null; confidence: string; data_quality: number | null; status: string; version: number; published_at: string; analysis_id: string | null;
  sports: { key: string; name: string }; prediction_results: { settlement: string; settled_at: string } | null; fixtures: FixtureRow; bookmakers: { name: string; slug: string } | null;
}

export const fixtureTitle = (f: Pick<FixtureRow, 'home' | 'away'>) => `${f.home?.name ?? '?'} vs ${f.away?.name ?? '?'}`;

export interface PredictionFilters { sport?: string; market?: string; confidence?: string; minOdds?: number; maxOdds?: number; day?: 'today' | 'tomorrow' | 'week'; valueOnly?: boolean }

function dayRange(day: PredictionFilters['day']) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const days = day === 'tomorrow' ? 1 : 0;
  const from = new Date(start.getTime() + days * 86_400_000);
  const to = new Date(from.getTime() + (day === 'week' ? 7 : 1) * 86_400_000);
  return { from: day === 'today' || day === 'week' ? new Date().toISOString() : from.toISOString(), to: to.toISOString() };
}

export async function listPredictions(f: PredictionFilters = {}, limit = 100): Promise<Prediction[]> {
  let q = supabase.from('predictions').select(PREDICTION_SELECT.replace('fixtures(', 'fixtures!inner(').replace('sports(', 'sports!inner(')).eq('status', 'published');
  const { from, to } = dayRange(f.day ?? 'week');
  q = q.gte('fixtures.kickoff_at', from).lt('fixtures.kickoff_at', to);
  if (f.sport) q = q.eq('sports.key', f.sport);
  if (f.market) q = q.eq('market', f.market);
  if (f.confidence) q = q.eq('confidence', f.confidence);
  if (f.minOdds) q = q.gte('odds_at_publish', f.minOdds);
  if (f.maxOdds) q = q.lte('odds_at_publish', f.maxOdds);
  if (f.valueOnly) q = q.gt('expected_value', 0);
  const rows = (await must(q.order('rank_score', { ascending: false, nullsFirst: false }).limit(limit))) as unknown as Prediction[];
  return rows;
}

export async function dailySelections(category: string, date = new Date().toISOString().slice(0, 10)): Promise<Prediction[]> {
  const rows = (await must(supabase.from('prediction_selections').select(`rank, predictions(${PREDICTION_SELECT})`).eq('category', category).eq('selection_date', date).order('rank'))) as unknown as { predictions: Prediction }[];
  return rows.map((r) => r.predictions).filter(Boolean);
}

export interface AccaLeg { id: string; prediction_id: string | null; label: string; odds: number | null; probability: number; position: number; bookmakers: { name: string } | null; fixtures: FixtureRow | null; predictions: { prediction_results: { settlement: string } | null } | null }
export interface Acca { id: string; kind: string; profile: string | null; title: string; target_odds: number | null; combined_odds: number | null; probability: number; independent_probability: number | null; expected_value: number | null; data_quality: number | null; research_summary: string | null; status: string; for_date: string | null; published_at: string | null; created_at: string; accumulator_results: { settlement: string; legs_won: number } | null; accumulator_selections: AccaLeg[] }

const ACCA_SELECT = `*, accumulator_results(settlement, legs_won), accumulator_selections(id, prediction_id, label, odds, probability, position, bookmakers(name), predictions(prediction_results(settlement)),
  fixtures(id, kickoff_at, status, home_score, away_score, elapsed_minutes, competitions(id, name, country_code), home:teams!fixtures_home_team_id_fkey(id, name, logo_url), away:teams!fixtures_away_team_id_fkey(id, name, logo_url)))`;

export async function listAccas(opts: { kind?: 'daily' | 'target' | 'custom'; date?: string; mine?: boolean } = {}): Promise<Acca[]> {
  let q = supabase.from('accumulators').select(ACCA_SELECT);
  if (opts.kind) q = q.eq('kind', opts.kind);
  if (opts.date) q = q.eq('for_date', opts.date);
  if (opts.mine) q = q.not('owner_user_id', 'is', null); else q = q.is('owner_user_id', null);
  const rows = (await must(q.order('created_at', { ascending: false }).limit(50))) as unknown as Acca[];
  rows.forEach((a) => a.accumulator_selections.sort((x, y) => x.position - y.position));
  return rows;
}

export async function getAcca(id: string): Promise<Acca> {
  const a = (await must(supabase.from('accumulators').select(ACCA_SELECT).eq('id', id).single())) as unknown as Acca;
  a.accumulator_selections.sort((x, y) => x.position - y.position);
  return a;
}

export interface Bookmaker { id: string; slug: string; name: string; logo_url: string | null; welcome_bonus: string | null; terms_text: string | null; terms_url: string | null; licence_info: string | null; featured: boolean }
export async function bookmakersFor(country: string | null | undefined): Promise<Bookmaker[]> {
  if (!country) return [];
  return (await must(supabase.rpc('bookmakers_for_country', { p_country: country }))) as Bookmaker[];
}

export interface Offer { id: string; bookmaker_id: string; title: string; description: string | null; terms: string | null; country_codes: string[]; ends_at: string | null; featured: boolean; campaign: string | null }
export async function offersFor(country: string | null | undefined, bookmakerIds: string[]): Promise<Offer[]> {
  if (!country || !bookmakerIds.length) return [];
  const rows = (await must(supabase.from('bookmaker_offers').select('*').in('bookmaker_id', bookmakerIds).order('featured', { ascending: false }))) as Offer[];
  return rows.filter((o) => !o.country_codes?.length || o.country_codes.includes(country));
}

export interface Ad { id: string; placement: string; title: string; body: string | null; image_url: string | null; destination_url: string | null; bookmaker_id: string | null; disclosure_label: string }
export async function adsFor(placement: string, country: string | null | undefined): Promise<Ad[]> {
  if (!country) return [];
  return (await must(supabase.rpc('active_ads', { p_placement: placement, p_country: country }))) as Ad[];
}

export interface OddsRow { id: string; bookmaker_id: string; market: string; pick: string; line: number | null; side: string | null; odds: number; status: string; provider: string; provider_updated_at: string | null; updated_at: string; bookmakers: { name: string; slug: string; logo_url: string | null } }
export async function oddsFor(fixtureId: string, allowedBookmakers: string[]): Promise<OddsRow[]> {
  if (!allowedBookmakers.length) return [];
  return (await must(supabase.from('bookmaker_odds').select('*, bookmakers(name, slug, logo_url)').eq('fixture_id', fixtureId).eq('status', 'open').in('bookmaker_id', allowedBookmakers))) as OddsRow[];
}

export const sameSelection = (o: Pick<OddsRow, 'market' | 'pick' | 'line' | 'side'>, p: Pick<Prediction, 'market' | 'pick' | 'line' | 'side'>) =>
  o.market === p.market && o.pick === p.pick && (o.line ?? null) === (p.line == null ? null : Number(p.line)) && (o.side ?? null) === (p.side ?? null);

async function callFunction<T>(name: string, body: unknown, allow404 = false): Promise<T | null> {
  const { data: s } = await supabase.auth.getSession();
  const res = await fetch(`${functionsUrl}/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, ...(s.session ? { Authorization: `Bearer ${s.session.access_token}` } : {}) },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (allow404 && res.status === 404) return null;
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json as T;
}

export type ClickSource = 'prediction' | 'accumulator' | 'odds_comparison' | 'bookmaker_page' | 'offer' | 'advertisement' | 'telegram' | 'other';

/** Resolves a tracked affiliate URL server-side; returns null when the bookmaker isn't available in the user's country. */
export async function affiliateUrl(bookmakerId: string, source: ClickSource, platform: string, opts: { sourceId?: string; campaign?: string } = {}): Promise<string | null> {
  const r = await callFunction<{ url: string }>('affiliate-redirect', { bookmaker: bookmakerId, source, source_id: opts.sourceId, platform, campaign: opts.campaign }, true);
  return r?.url ?? null;
}

export interface BuiltAcca {
  evaluation: { combinedOdds: number | null; independentProbability: number; probability: number; expectedValue: number | null; correlations: { legs: [string, string]; reason: string; factor: number }[]; missingOdds: string[]; dataQuality: number };
  legs: { id: string; label: string; probability: number; odds: number | null; bookmaker: string | null }[];
  comparison: { bookmaker_id: string; name: string; logo_url: string | null; combined_odds: number }[];
  saved_id: string | null;
  odds_note: string;
}
export const buildAcca = async (prediction_ids: string[], save?: { title: string }) =>
  (await callFunction<BuiltAcca>('build-accumulator', { prediction_ids, save: !!save, title: save?.title }))!;
