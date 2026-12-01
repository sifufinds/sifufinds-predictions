import { Badge, Card, Field, Filters, Flash, PageHeader, Pager, Table, Td } from '@/components/ui';
import { requireAdmin } from '@/lib/admin';
import { dt, one } from '@/lib/format';

const PAGE = 50;
type N = { name: string };

export default async function Fixtures({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const page = Math.max(1, Number(sp.page ?? 1));
  const { data: sports } = await supabase.from('sports').select('id, name').order('sort_order');
  const upcoming = (sp.when ?? 'upcoming') === 'upcoming';
  let q = supabase.from('fixtures')
    .select('id, kickoff_at, status, home_score, away_score, provider, provider_id, updated_at, live_data_available, home:home_team_id(name), away:away_team_id(name), competitions(name), sports(name), predictions(count), bookmaker_odds(count)')
    .order('kickoff_at', { ascending: upcoming }).range((page - 1) * PAGE, page * PAGE);
  const now = new Date().toISOString();
  q = upcoming ? q.gte('kickoff_at', now) : q.lt('kickoff_at', now);
  if (sp.sport) q = q.eq('sport_id', sp.sport);
  if (sp.status) q = q.eq('status', sp.status);
  const { data, error } = await q;
  const rows = (data ?? []).slice(0, PAGE);
  return (
    <>
      <PageHeader title="Fixtures" sub="Synced from the configured sports provider. Fixtures are never created by hand." />
      <Flash sp={sp} />
      <Card>
        <Filters>
          <Field label="When" name="when" defaultValue={sp.when ?? 'upcoming'} options={[['upcoming', 'Upcoming'], ['past', 'Past']]} />
          <Field label="Sport" name="sport" defaultValue={sp.sport} options={[['', 'All'], ...(sports ?? []).map((s) => [s.id, s.name] as [string, string])]} />
          <Field label="Status" name="status" defaultValue={sp.status} options={[['', 'All'], 'scheduled', 'live', 'finished', 'postponed', 'cancelled', 'abandoned']} />
        </Filters>
        {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
        <Table head={['Kick-off', 'Fixture', 'Competition', 'Status', 'Score', 'Predictions', 'Odds rows', 'Source']} empty="No fixtures. Run the fixture sync from Integrations once a provider key is configured.">
          {rows.map((f) => (
            <tr key={f.id}>
              <Td className="whitespace-nowrap">{dt(f.kickoff_at)}</Td>
              <Td className="font-medium">{one(f.home as unknown as N)?.name} v {one(f.away as unknown as N)?.name}</Td>
              <Td>{one(f.competitions as unknown as N)?.name}<div className="text-xs text-gray-500">{one(f.sports as unknown as N)?.name}</div></Td>
              <Td><Badge>{f.status}</Badge></Td>
              <Td>{f.home_score != null ? `${f.home_score}–${f.away_score}` : '—'}</Td>
              <Td>{(f.predictions as unknown as { count: number }[])?.[0]?.count ?? 0}</Td>
              <Td>{(f.bookmaker_odds as unknown as { count: number }[])?.[0]?.count ?? 0}</Td>
              <Td className="text-xs text-gray-500">{f.provider} #{f.provider_id}<div>updated {dt(f.updated_at)}</div></Td>
            </tr>
          ))}
        </Table>
        <Pager page={page} hasMore={(data ?? []).length > PAGE} sp={sp} />
      </Card>
    </>
  );
}
