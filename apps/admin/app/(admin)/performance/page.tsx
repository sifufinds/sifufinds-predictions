import { Card, Field, Filters, PageHeader, Stat, Table, Td } from '@/components/ui';
import { requireAdmin } from '@/lib/admin';
import { dt, fixed, pct } from '@/lib/format';
import { summarise, calibration, type PerfRow } from '@/lib/performance';

export default async function Performance({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const days = Math.min(730, Math.max(1, Number(sp.days ?? 90)));
  let q = supabase.from('prediction_performance_rows').select('id, published_at, market, confidence, probability, odds_at_publish, sport, settlement').gte('published_at', new Date(Date.now() - days * 86400000).toISOString()).limit(20000);
  if (sp.sport) q = q.eq('sport', sp.sport);
  const [{ data, error }, { data: models }, { data: sports }] = await Promise.all([
    q,
    supabase.from('model_versions').select('id, sport_key, name, version, active, model_performance(market, source, forecasts, brier, log_loss, ece, created_at)').order('trained_at', { ascending: false }).limit(20),
    supabase.from('sports').select('key, name').order('sort_order'),
  ]);
  const rows = (data ?? []) as PerfRow[];
  const all = summarise(rows);
  const group = (key: (r: PerfRow) => string) => Object.entries(rows.reduce<Record<string, PerfRow[]>>((m, r) => { (m[key(r)] ??= []).push(r); return m; }, {})).map(([k, v]) => [k, summarise(v)] as const).sort((a, b) => b[1].settled - a[1].settled);
  const head = ['Group', 'Published', 'Settled', 'Hit rate', 'Avg. prob.', 'Brier', 'Profit (units)', 'ROI'];
  const row = (k: string, s: ReturnType<typeof summarise>) => (
    <tr key={k}><Td className="font-medium">{k}</Td><Td>{s.total}</Td><Td>{s.settled}</Td><Td>{pct(s.hitRate)}</Td><Td>{pct(s.avgProbability)}</Td><Td>{fixed(s.brier, 3)}</Td>
      <Td className={s.profit != null && s.profit < 0 ? 'text-red-600' : 'text-green-700'}>{fixed(s.profit)}</Td><Td>{pct(s.roi)}</Td></tr>
  );
  return (
    <>
      <PageHeader title="Performance" sub="Every published prediction counts, including losses. Profit uses 1 unit level stakes at the odds recorded at publication." />
      <Filters>
        <Field label="Period (days)" name="days" type="number" defaultValue={days} />
        <Field label="Sport" name="sport" defaultValue={sp.sport} options={[['', 'All'], ...(sports ?? []).map((x) => [x.key, x.name] as [string, string])]} />
      </Filters>
      {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Published" value={all.total} /><Stat label="Settled" value={all.settled} hint={`${all.unresolved} unresolved`} />
        <Stat label="Hit rate" value={pct(all.hitRate)} /><Stat label="ROI" value={pct(all.roi)} hint={`${fixed(all.profit)} units`} /><Stat label="Brier score" value={fixed(all.brier, 3)} hint="Lower is better" />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="By market"><Table head={head}>{group((r) => r.market).map(([k, s]) => row(k, s))}</Table></Card>
        <Card title="By confidence"><Table head={head}>{group((r) => r.confidence).map(([k, s]) => row(k, s))}</Table></Card>
        <Card title="By sport"><Table head={head}>{group((r) => r.sport).map(([k, s]) => row(k, s))}</Table></Card>
        <Card title="Calibration (settled, excluding voids)">
          <Table head={['Predicted band', 'Count', 'Avg. predicted', 'Actual hit rate']}>
            {calibration(rows).map((b) => <tr key={b.label}><Td>{b.label}</Td><Td>{b.count}</Td><Td>{pct(b.predicted)}</Td><Td className={b.actual != null && b.predicted != null && Math.abs(b.actual - b.predicted) > 0.1 ? 'text-yellow-700' : ''}>{pct(b.actual)}</Td></tr>)}
          </Table>
        </Card>
      </div>
      <Card title="Model versions">
        <Table head={['Model', 'Version', 'Active', 'Latest evaluation', 'Forecasts', 'Brier', 'Log loss', 'ECE']} empty="No model versions recorded yet.">
          {(models ?? []).map((m) => {
            const e = [...(m.model_performance ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
            return <tr key={m.id}><Td>{m.sport_key} · {m.name}</Td><Td>{m.version}</Td><Td>{m.active ? 'Yes' : 'No'}</Td><Td>{e ? `${e.source} ${e.market} · ${dt(e.created_at)}` : '—'}</Td><Td>{e?.forecasts ?? '—'}</Td><Td>{fixed(e?.brier, 4)}</Td><Td>{fixed(e?.log_loss, 4)}</Td><Td>{fixed(e?.ece, 4)}</Td></tr>;
          })}
        </Table>
      </Card>
    </>
  );
}
