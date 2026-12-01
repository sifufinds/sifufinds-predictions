import { WRITE_ROLES, requireAdmin } from '@/lib/admin';

// Spreadsheet apps execute cells starting with these characters as formulas.
const cell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) && !/^\+\d+$/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** CSV of verified, active users who opted in to promotions, for SMS/WhatsApp/Telegram/email campaigns. */
export async function GET() {
  const { supabase, role } = await requireAdmin();
  if (!WRITE_ROLES.includes(role)) return new Response('Forbidden', { status: 403 });
  const { data, error } = await supabase.from('user_profiles')
    .select('first_name, last_name, country_code, phone_e164, telegram_username, marketing_consent_at, users!inner(email, status, email_verified_at)')
    .eq('marketing_consent', true).eq('users.status', 'active').not('users.email_verified_at', 'is', null)
    .order('marketing_consent_at', { ascending: false }).limit(50000);
  if (error) return new Response(error.message, { status: 500 });
  const head = ['first_name', 'last_name', 'email', 'mobile', 'telegram', 'country', 'opted_in_at'];
  const rows = (data ?? []).map((p) => {
    const u = (Array.isArray(p.users) ? p.users[0] : p.users) as { email: string } | undefined;
    return [p.first_name, p.last_name, u?.email, p.phone_e164, p.telegram_username ? `@${p.telegram_username}` : '', p.country_code, p.marketing_consent_at].map(cell).join(',');
  });
  return new Response([head.join(','), ...rows].join('\r\n') + '\r\n', {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="sifufinds-opted-in-${new Date().toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store' },
  });
}
