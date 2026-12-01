// Delivers scheduled notifications via Expo Push (and the Telegram channel when requested), honouring
// user preferences, quiet hours and the daily per-user cap.
// notifications.audience: { pref?: string, countries?: string[], user_ids?: string[], telegram?: boolean }
import { adminClient, setting } from '../_shared/supabase.ts';
import { handler, json, requireJobAuth } from '../_shared/http.ts';
import { runJob, loggedFetch } from '../_shared/jobs.ts';
import { inQuietHours } from '../_shared/notify.ts';

// deno-lint-ignore no-explicit-any
type Row = any;
const PREF_BY_CATEGORY: Record<string, string> = {
  daily_best: 'notify_daily_best', accumulators: 'notify_accumulators', upcoming: 'notify_upcoming', prediction_updates: 'notify_prediction_updates',
  team_news: 'notify_team_news', odds_movements: 'notify_odds_movements', results: 'notify_results', promotions: 'notify_promotions', sponsored: 'notify_sponsored',
};
const MARKETING_CATEGORIES = new Set(['promotions', 'sponsored']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(handler(async (req) => {
  await requireJobAuth(req, ['super_admin', 'admin', 'editor']);
  const db = adminClient();
  const fetcher = loggedFetch(db, 'expo_push');
  const result = await runJob(db, 'send-notifications', async () => {
    const cap = await setting(db, 'notification_daily_cap', 4);
    const { data: due } = await db.from('notifications').select('*').eq('status', 'scheduled').lte('scheduled_at', new Date().toISOString()).limit(20);
    let sent = 0, skipped = 0, invalidTokens = 0;
    for (const n of due ?? []) {
      const { data: claimed } = await db.from('notifications').update({ status: 'sending' }).eq('id', n.id).eq('status', 'scheduled').select('id');
      if (!claimed?.length) continue;
      try {
        const aud = n.audience ?? {};
        const pref = aud.pref ?? PREF_BY_CATEGORY[n.category];
        const byCountry = !!aud.countries?.length;
        // Offers go only to users who ticked the separate marketing opt-in, whatever the audience says.
        const promo = MARKETING_CATEGORIES.has(n.category);
        const profileJoin = byCountry || promo ? ', user_profiles!inner(country_code, marketing_consent)' : '';
        let q = db.from('user_preferences')
          .select(`user_id, timezone, quiet_hours_start, quiet_hours_end, users!inner(status, email_verified_at${profileJoin})`)
          .eq('users.status', 'active').not('users.email_verified_at', 'is', null);
        if (pref) q = q.eq(pref, true);
        if (promo) q = q.eq('users.user_profiles.marketing_consent', true);
        if (byCountry) q = q.in('users.user_profiles.country_code', aud.countries);
        if (Array.isArray(aud.user_ids) && aud.user_ids.length) q = q.in('user_id', aud.user_ids.filter((id: unknown) => typeof id === 'string' && UUID.test(id)));
        const { data: users, error } = await q.limit(50_000);
        if (error) throw error;
        const now = new Date();
        const since = new Date(Date.now() - 86_400_000).toISOString();
        const eligible: string[] = [];
        for (const u of users ?? []) {
          if (inQuietHours(now, u.timezone, u.quiet_hours_start, u.quiet_hours_end)) { skipped++; continue; }
          eligible.push(u.user_id);
        }
        const capped: string[] = [];
        for (let i = 0; i < eligible.length; i += 500) {
          const chunk = eligible.slice(i, i + 500);
          const { data: recent } = await db.from('user_notifications').select('user_id').in('user_id', chunk).gt('created_at', since);
          const c = new Map<string, number>();
          for (const r of recent ?? []) c.set(r.user_id, (c.get(r.user_id) ?? 0) + 1);
          for (const id of chunk) ((c.get(id) ?? 0) < cap ? capped.push(id) : skipped++);
        }
        for (let i = 0; i < capped.length; i += 1000) {
          await db.from('user_notifications').upsert(capped.slice(i, i + 1000).map((user_id) => ({ notification_id: n.id, user_id })), { onConflict: 'notification_id,user_id', ignoreDuplicates: true });
        }
        const tokens: Row[] = [];
        for (let i = 0; i < capped.length; i += 500) {
          const { data } = await db.from('push_tokens').select('id, token').in('user_id', capped.slice(i, i + 500));
          tokens.push(...(data ?? []));
        }
        const accessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
        for (let i = 0; i < tokens.length; i += 100) {
          const batch = tokens.slice(i, i + 100);
          const res = await fetcher('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
            body: JSON.stringify(batch.map((t) => ({ to: t.token, title: n.title, body: n.body, data: { ...(n.data ?? {}), notificationId: n.id }, sound: 'default' }))),
          });
          const tickets: Row[] = (await res.json()).data ?? [];
          const dead = batch.filter((_, k) => tickets[k]?.details?.error === 'DeviceNotRegistered').map((t) => t.id);
          if (dead.length) { invalidTokens += dead.length; await db.from('push_tokens').delete().in('id', dead); }
        }
        if (aud.telegram) {
          const bot = Deno.env.get('TELEGRAM_BOT_TOKEN'), chat = Deno.env.get('TELEGRAM_CHANNEL_ID');
          if (bot && chat) await loggedFetch(db, 'telegram')(`https://api.telegram.org/bot${bot}/sendMessage`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chat, text: `${n.title}\n\n${n.body}\n\n18+ | Gamble responsibly.`, disable_web_page_preview: true }),
          }, '/bot<redacted>/sendMessage');
        }
        await db.from('notifications').update({ status: 'sent', sent_at: new Date().toISOString(), recipients: capped.length }).eq('id', n.id);
        sent++;
      } catch (e) {
        await db.from('notifications').update({ status: 'failed', error: String((e as Error).message ?? e).slice(0, 500) }).eq('id', n.id);
      }
    }
    return { sent, skipped, invalid_tokens: invalidTokens };
  });
  return json(result);
}));
