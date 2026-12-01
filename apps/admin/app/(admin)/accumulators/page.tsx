import { Badge, Card, Field, Filters, Flash, PageHeader, Pager, Table, Td } from '@/components/ui';
import { requireAdmin } from '@/lib/admin';
import { dt, odds, one, pct } from '@/lib/format';

const PAGE = 40;

export default async function Accumulators({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const page = Math.max(1, Number(sp.page ?? 1));
  let q = supabase.from('accumulators')
    .select('id, kind, profile, title, target_odds, combined_odds, probability, independent_probability, expected_value, status, for_date, created_at, correlations, accumulator_selections(position, label, odds, probability), accumulator_results(settlement, settled_odds)')
    .order('created_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE);
  q = sp.kind ? q.eq('kind', sp.kind) : q.neq('kind', 'custom');
  if (sp.status) q = q.eq('status', sp.status);
  if (sp.date) q = q.eq('for_date', sp.date);
  const { data, error } = await q;
  const rows = (data ?? []).slice(0, PAGE);
  return (
    <>
      <PageHeader title="Accumulators" sub="Daily profiles and target-odds accumulators built from published predictions. Correlated legs are adjusted or rejected by the engine." />
      <Flash sp={sp} />
      <Card>
        <Filters>
          <Field label="Kind" name="kind" defaultValue={sp.kind} options={[['', 'Daily + target'], 'daily', 'target', 'custom']} />
          <Field label="Status" name="status" defaultValue={sp.status} options={[['', 'All'], 'published', 'settled', 'draft']} />
          <Field label="Date" name="date" type="date" defaultValue={sp.date} />
        </Filters>
        {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
        <Table head={['Accumulator', 'Legs', 'Odds', 'Probability', 'EV', 'Status', 'Result']} empty="No accumulators yet.">
          {rows.map((a) => {
            const legs = [...(a.accumulator_selections ?? [])].sort((x, y) => x.position - y.position);
            const res = one(a.accumulator_results as unknown as { settlement: string; settled_odds: number | null });
            return (
              <tr key={a.id}>
                <Td><div className="font-medium">{a.title}</div><div className="text-xs text-gray-500">{a.kind}{a.profile ? ` · ${a.profile}` : ''}{a.target_odds ? ` · target ${a.target_odds}` : ''} · {a.for_date ?? dt(a.created_at)}</div></Td>
                <Td>
                  {legs.length ? <ol className="list-decimal pl-4 text-xs">{legs.map((l) => <li key={l.position}>{l.label} @ {odds(l.odds)} ({pct(l.probability)})</li>)}</ol> : <span className="text-xs text-red-600">No legs stored</span>}
                  {Array.isArray(a.correlations) && a.correlations.length ? <div className="mt-1 text-xs text-yellow-700">{a.correlations.length} correlation adjustment(s)</div> : null}
                </Td>
                <Td>{odds(a.combined_odds)}</Td>
                <Td>{pct(a.probability)}<div className="text-xs text-gray-500">indep. {pct(a.independent_probability)}</div></Td>
                <Td>{a.expected_value == null ? '—' : pct(a.expected_value)}</Td>
                <Td><Badge>{a.status}</Badge></Td>
                <Td>{res ? <Badge>{res.settlement}</Badge> : '—'}</Td>
              </tr>
            );
          })}
        </Table>
        <Pager page={page} hasMore={(data ?? []).length > PAGE} sp={sp} />
      </Card>
    </>
  );
}
