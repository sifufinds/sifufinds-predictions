import Link from 'next/link';
import { Badge, Card, Stat, Table, Td, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/admin';
import { dt } from '@/lib/format';

type Analytics = {
  dau: number; mau: number; registrations: number; verified: number; total_users: number; saved_predictions: number;
  affiliate_clicks: { bookmaker: string; clicks: number }[]; conversions: { bookmaker: string; event: string; count: number }[];
  ads: { ad: string; impressions: number; clicks: number }[]; daily_active: { day: string; users: number }[];
};

export default async function Dashboard() {
  const { supabase } = await requireAdmin();
  const today = new Date().toISOString().slice(0, 10);
  const [an, pending, published, fixtures, jobs, integrations] = await Promise.all([
    supabase.rpc('admin_analytics', { p_days: 30 }),
    supabase.from('predictions').select('id', { count: 'exact', head: true }).eq('status', 'pending_review'),
    supabase.from('predictions').select('id', { count: 'exact', head: true }).eq('status', 'published').gte('published_at', today),
    supabase.from('fixtures').select('id', { count: 'exact', head: true }).gte('kickoff_at', new Date().toISOString()).lte('kickoff_at', new Date(Date.now() + 86400000 * 3).toISOString()),
    supabase.from('job_runs').select('id, job, status, started_at, finished_at').order('started_at', { ascending: false }).limit(8),
    supabase.from('api_integrations').select('key, name, enabled, last_success_at, last_error_at, last_error').order('kind'),
  ]);
  const a = (an.data ?? {}) as Partial<Analytics>;
  const clicks = (a.affiliate_clicks ?? []).reduce((s, x) => s + x.clicks, 0);
  const maxDau = Math.max(1, ...(a.daily_active ?? []).map((d) => d.users));
  return (
    <>
      <PageHeader title="Dashboard" sub="Last 30 days unless stated" />
      {an.error ? <p className="mb-4 text-sm text-red-600">Analytics unavailable: {an.error.message}</p> : null}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Daily active users" value={a.dau ?? '—'} />
        <Stat label="Monthly active users" value={a.mau ?? '—'} />
        <Stat label="New registrations" value={a.registrations ?? '—'} hint={`${a.verified ?? 0} of ${a.total_users ?? 0} users verified`} />
        <Stat label="Affiliate clicks" value={clicks} />
        <Stat label="Awaiting review" value={<Link className="underline" href="/predictions?status=pending_review">{pending.count ?? 0}</Link>} />
        <Stat label="Published today" value={published.count ?? 0} />
        <Stat label="Fixtures next 72h" value={fixtures.count ?? 0} />
        <Stat label="Saved predictions" value={a.saved_predictions ?? '—'} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Daily active users">
          {(a.daily_active ?? []).length ? (
            <div className="flex h-32 items-end gap-1" aria-label="Daily active users chart">
              {(a.daily_active ?? []).map((d) => <div key={d.day} title={`${d.day}: ${d.users}`} className="flex-1 rounded-t bg-brand" style={{ height: `${(d.users / maxDau) * 100}%` }} />)}
            </div>
          ) : <p className="text-sm text-gray-400">No activity recorded yet.</p>}
        </Card>
        <Card title="Provider health">
          <Table head={['Integration', 'Enabled', 'Last success', 'Last error']}>
            {(integrations.data ?? []).map((i) => (
              <tr key={i.key}><Td>{i.name}</Td><Td><Badge tone={i.enabled ? 'green' : 'gray'}>{i.enabled ? 'on' : 'off'}</Badge></Td><Td>{dt(i.last_success_at)}</Td>
                <Td className="max-w-xs text-xs text-red-600">{i.last_error_at && (!i.last_success_at || i.last_error_at > i.last_success_at) ? `${dt(i.last_error_at)}: ${i.last_error ?? ''}` : '—'}</Td></tr>
            ))}
          </Table>
        </Card>
        <Card title="Recent jobs">
          <Table head={['Job', 'Status', 'Started', 'Finished']}>
            {(jobs.data ?? []).map((j) => <tr key={j.id}><Td>{j.job}</Td><Td><Badge>{j.status}</Badge></Td><Td>{dt(j.started_at)}</Td><Td>{dt(j.finished_at)}</Td></tr>)}
          </Table>
        </Card>
        <Card title="Top bookmakers by clicks">
          <Table head={['Bookmaker', 'Clicks']}>
            {(a.affiliate_clicks ?? []).slice(0, 8).map((c) => <tr key={c.bookmaker}><Td>{c.bookmaker}</Td><Td>{c.clicks}</Td></tr>)}
          </Table>
        </Card>
      </div>
    </>
  );
}
