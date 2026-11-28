import { Badge, Card, Field, Filters, Flash, PageHeader, Pager, Table, Td } from '@/components/ui';
import { requireAdmin } from '@/lib/admin';
import { dt, odds, one } from '@/lib/format';

const PAGE = 100;
type N = { name: string };

export default async function Odds({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const page = Math.max(1, Number(sp.page ?? 1));
  const { data: bks } = await supabase.from('bookmakers').select('id, name').order('name');
  let q = supabase.from('bookmaker_odds')
    .select('id, market, pick, line, side, odds, status, provider, provider_updated_at, updated_at, bookmakers(name), fixtures!inner(kickoff_at, home:home_team_id(name), away:away_team_id(name))')
    .gte('fixtures.kickoff_at', new Date().toISOString())
    .order('updated_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE);
  if (sp.bookmaker) q = q.eq('bookmaker_id', sp.bookmaker);
  if (sp.status) q = q.eq('status', sp.status);
  if (sp.market) q = q.eq('market', sp.market);
  const [{ data, error }, { count: suspended }, { data: credits }] = await Promise.all([
    q,
    supabase.from('bookmaker_odds').select('id', { count: 'exact', head: true }).eq('status', 'suspended'),
    supabase.from('api_integrations').select('name, config, last_success_at').eq('kind', 'odds'),
  ]);
  const rows = (data ?? []).slice(0, PAGE);
  const stale = Date.now() - 6 * 3600_000;
  return (
    <>
      <PageHeader title="Odds" sub="Latest provider prices for upcoming fixtures. Prices are delayed snapshots, never shown to users as real-time." />
      <Flash sp={sp} />
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm"><div className="text-xs uppercase text-gray-500">Suspended prices</div><div className="text-2xl font-bold text-brand-dark">{suspended ?? 0}</div><div className="text-xs text-gray-400">Missing from the latest provider response</div></div>
        {(credits ?? []).map((c) => (
          <div key={c.name} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm"><div className="text-xs uppercase text-gray-500">{c.name}</div>
            <div className="text-2xl font-bold text-brand-dark">{(c.config as { remaining_credits?: number })?.remaining_credits ?? '—'}</div><div className="text-xs text-gray-400">credits remaining · last sync {dt(c.last_success_at)}</div></div>
        ))}
      </div>
      <Card>
        <Filters>
          <Field label="Bookmaker" name="bookmaker" defaultValue={sp.bookmaker} options={[['', 'All'], ...(bks ?? []).map((b) => [b.id, b.name] as [string, string])]} />
          <Field label="Status" name="status" defaultValue={sp.status} options={[['', 'All'], 'open', 'suspended']} />
          <Field label="Market" name="market" defaultValue={sp.market} placeholder="1X2" />
        </Filters>
        {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
        <Table head={['Fixture', 'Bookmaker', 'Market', 'Pick', 'Odds', 'Status', 'Provider time']} empty="No odds for upcoming fixtures. Run the odds sync once an odds provider key is configured.">
          {rows.map((o) => {
            const f = one(o.fixtures as unknown as { kickoff_at: string; home: N; away: N });
            const ts = o.provider_updated_at ?? o.updated_at;
            return (
              <tr key={o.id}>
                <Td>{one(f?.home)?.name} v {one(f?.away)?.name}<div className="text-xs text-gray-500">{dt(f?.kickoff_at)}</div></Td>
                <Td>{one(o.bookmakers as unknown as N)?.name}</Td>
                <Td>{o.market}{o.line != null ? ` ${o.line}` : ''}</Td>
                <Td>{o.pick}{o.side ? ` (${o.side})` : ''}</Td>
                <Td className="font-semibold">{odds(o.odds)}</Td>
                <Td><Badge>{o.status}</Badge></Td>
                <Td className={new Date(ts).getTime() < stale ? 'text-yellow-700' : ''}>{dt(ts)} <span className="text-xs text-gray-400">({o.provider})</span></Td>
              </tr>
            );
          })}
        </Table>
        <Pager page={page} hasMore={(data ?? []).length > PAGE} sp={sp} />
      </Card>
    </>
  );
}
