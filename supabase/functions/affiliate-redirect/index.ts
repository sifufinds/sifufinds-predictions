// Records an affiliate click and redirects to the country-appropriate affiliate URL.
// GET  ?bookmaker=<uuid>&source=<type>&source_id=<uuid>&campaign=<text>&platform=web  -> 302
// POST { bookmaker, source, source_id, campaign, platform } with user JWT -> { url }
import { adminClient } from '../_shared/supabase.ts';
import { cors, handler, json, HttpError } from '../_shared/http.ts';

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

  let userId: string | null = null, country: string | null = null;
  const auth = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (auth) {
    const { data } = await db.auth.getUser(auth);
    if (data.user) {
      userId = data.user.id;
      const { data: prof } = await db.from('user_profiles').select('country_code').eq('user_id', userId).maybeSingle();
      country = prof?.country_code ?? null;
    }
  }
  country ??= (req.headers.get('cf-ipcountry') ?? req.headers.get('x-country-code') ?? '').toUpperCase().slice(0, 2) || null;
  if (!country) throw new HttpError(400, 'country could not be determined');

  const { data: link } = await db.rpc('resolve_affiliate_link', { p_bookmaker: bookmaker, p_country: country, p_campaign: p.campaign ?? null }).maybeSingle();
  // deno-lint-ignore no-explicit-any
  const target = (link as any)?.url as string | undefined;
  if (!target) throw new HttpError(404, 'This bookmaker is not available in your country');

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  await db.from('affiliate_clicks').insert({
    user_id: userId, bookmaker_id: bookmaker, affiliate_link_id: (link as { link_id: string }).link_id, country_code: country,
    campaign: p.campaign ?? null, source_type: SOURCES.has(p.source) ? p.source : 'other', source_id: uuid.test(p.source_id ?? '') ? p.source_id : null,
    platform: ['ios', 'android', 'web'].includes(p.platform) ? p.platform : null, ip_hash: await hashIp(ip),
  });
  if (req.method === 'POST') return json({ url: target });
  return new Response(null, { status: 302, headers: { ...cors, Location: target, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}));
