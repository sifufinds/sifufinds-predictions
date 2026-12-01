// Records an affiliate click and redirects to the country-appropriate affiliate URL.
// Requires a signed-in, active account; eligibility uses the verified profile country only.
// GET  ?bookmaker=<uuid>&source=<type>&source_id=<uuid>&campaign=<text>&platform=web  -> 302
// POST { bookmaker, source, source_id, campaign, platform } -> { url }
import { adminClient } from '../_shared/supabase.ts';
import { cors, handler, json, HttpError, requireVerifiedUser } from '../_shared/http.ts';

const SOURCES = new Set(['prediction', 'accumulator', 'odds_comparison', 'bookmaker_page', 'offer', 'advertisement', 'telegram', 'other']);
const uuid = /^[0-9a-f-]{36}$/i;

async function hashIp(ip: string | null): Promise<string | null> {
  const salt = Deno.env.get('CLICK_HASH_SALT');
  if (!ip || !salt) return null;
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${ip}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(handler(async (req) => {
  const url = new URL(req.url);
  const p = req.method === 'POST' ? await req.json().catch(() => ({})) : Object.fromEntries(url.searchParams);
  const bookmaker = String(p.bookmaker ?? '');
  if (!uuid.test(bookmaker)) throw new HttpError(400, 'invalid bookmaker');
  const db = adminClient();

  const userId = (await requireVerifiedUser(req)).id;
  const { data: prof } = await db.from('user_profiles').select('country_code').eq('user_id', userId).maybeSingle();
  const country: string | null = prof?.country_code ?? null;
  if (!country) throw new HttpError(400, 'Set your country in your profile to see bookmakers');

  const { data: link } = await db.rpc('resolve_affiliate_link', { p_bookmaker: bookmaker, p_country: country, p_campaign: p.campaign ?? null }).maybeSingle();
  // deno-lint-ignore no-explicit-any
  const target = (link as any)?.url as string | undefined;
  if (!target) throw new HttpError(404, 'This bookmaker is not available in your country');

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  // Repeat taps within a minute are one click, so scripted requests cannot inflate affiliate stats.
  const { count: recent } = await db.from('affiliate_clicks').select('id', { count: 'exact', head: true })
    .eq('user_id', userId).eq('bookmaker_id', bookmaker).gt('created_at', new Date(Date.now() - 60_000).toISOString());
  if (!recent) await db.from('affiliate_clicks').insert({
    user_id: userId, bookmaker_id: bookmaker, affiliate_link_id: (link as { link_id: string }).link_id, country_code: country,
    campaign: p.campaign ?? null, source_type: SOURCES.has(p.source) ? p.source : 'other', source_id: uuid.test(p.source_id ?? '') ? p.source_id : null,
    platform: ['ios', 'android', 'web'].includes(p.platform) ? p.platform : null, ip_hash: await hashIp(ip),
  });
  if (req.method === 'POST') return json({ url: target });
  return new Response(null, { status: 302, headers: { ...cors, Location: target, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}));
