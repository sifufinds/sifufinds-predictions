import { Badge, Card, Field, Filters, Flash, PageHeader, Pager, Table, Td } from '@/components/ui';
import { EDITOR_ROLES, requireAdmin } from '@/lib/admin';
import { dt, fixed, odds, one, pct } from '@/lib/format';
import { setPredictionStatus } from './actions';

const PAGE = 50;
type Team = { name: string };

export default async function Predictions({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, role } = await requireAdmin();
  const canEdit = EDITOR_ROLES.includes(role);
  const page = Math.max(1, Number(sp.page ?? 1));
  let q = supabase.from('predictions')
    .select('id, market, label, probability, fair_odds, odds_at_publish, expected_value, confidence, data_quality, status, version, published_at, created_at, bookmakers:bookmaker_at_publish(name), fixtures!inner(kickoff_at, status, home:home_team_id(name), away:away_team_id(name), competitions(name)), sports(name), prediction_results(settlement)')
    .order('created_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE);
  if (sp.status) q = q.eq('status', sp.status);
  if (sp.confidence) q = q.eq('confidence', sp.confidence);
  if (sp.market) q = q.ilike('market', `%${sp.market}%`);
  const { data, error } = await q;
  const rows = (data ?? []).slice(0, PAGE);
  return (
    <>
      <PageHeader title="Predictions" sub="Review model output before publication. Published predictions are immutable; corrections are new versions that supersede the old one." />
      <Flash sp={sp} />
      <Card>
        <Filters>
          <Field label="Status" name="status" defaultValue={sp.status} options={[['', 'All'], 'pending_review', 'approved', 'published', 'rejected', 'superseded']} />
          <Field label="Confidence" name="confidence" defaultValue={sp.confidence} options={[['', 'All'], 'high', 'medium', 'low', 'unrated']} />
          <Field label="Market" name="market" defaultValue={sp.market} placeholder="e.g. 1X2, OU" />
        </Filters>
        {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
        <form id="bulk" />
        <Table head={[canEdit ? 'Select' : '', 'Fixture', 'Selection', 'Model prob.', 'Fair', 'Best odds', 'EV', 'Confidence', 'Data', 'Status', 'Result']} empty="No predictions match. Predictions appear after provider data is synced and the generator runs.">
          {rows.map((p) => {
            const f = one(p.fixtures as unknown as { kickoff_at: string; home: Team; away: Team; competitions: { name: string } });
            return (
              <tr key={p.id}>
                <Td>{canEdit && ['pending_review', 'approved', 'published'].includes(p.status) ? <input type="checkbox" form="bulk" name="id" value={p.id} aria-label={`Select ${p.label}`} className="h-4 w-4 accent-brand" /> : null}</Td>
                <Td><div className="font-medium">{one(f?.home)?.name} v {one(f?.away)?.name}</div><div className="text-xs text-gray-500">{one(f?.competitions)?.name} · {dt(f?.kickoff_at)}</div></Td>
                <Td><div>{p.label}</div><div className="text-xs text-gray-500">{p.market} · v{p.version}</div></Td>
                <Td>{pct(p.probability)}</Td>
                <Td>{odds(p.fair_odds)}</Td>
                <Td>{odds(p.odds_at_publish)}<div className="text-xs text-gray-500">{one(p.bookmakers as unknown as { name: string })?.name}</div></Td>
                <Td className={Number(p.expected_value) > 0 ? 'text-green-700' : ''}>{p.expected_value == null ? '—' : pct(p.expected_value)}</Td>
                <Td><Badge tone={p.confidence === 'high' ? 'green' : p.confidence === 'medium' ? 'gold' : 'gray'}>{p.confidence}</Badge></Td>
                <Td>{fixed(p.data_quality)}</Td>
                <Td><Badge>{p.status}</Badge>{p.published_at ? <div className="text-xs text-gray-500">{dt(p.published_at)}</div> : null}</Td>
                <Td>{one(p.prediction_results as unknown as { settlement: string })?.settlement ? <Badge>{one(p.prediction_results as unknown as { settlement: string })!.settlement}</Badge> : '—'}</Td>
              </tr>
            );
          })}
        </Table>
        {canEdit ? (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-100 pt-4">
            <span className="self-center text-sm text-gray-500">With selected:</span>
            <button form="bulk" formAction={setPredictionStatus.bind(null, 'published')} className="cursor-pointer rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-dark">Publish</button>
            <button form="bulk" formAction={setPredictionStatus.bind(null, 'approved')} className="cursor-pointer rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold hover:bg-gray-50">Approve</button>
            <button form="bulk" formAction={setPredictionStatus.bind(null, 'rejected')} className="cursor-pointer rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700">Reject</button>
            <button form="bulk" formAction={setPredictionStatus.bind(null, 'superseded')} className="cursor-pointer rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold hover:bg-gray-50">Withdraw (supersede)</button>
          </div>
        ) : <p className="mt-4 text-xs text-gray-400">Your role is read-only for predictions.</p>}
        <Pager page={page} hasMore={(data ?? []).length > PAGE} sp={sp} />
      </Card>
      <p className="text-xs text-gray-400">Publishing is blocked by the database once a fixture has kicked off. Probabilities come only from the deterministic model; nothing here edits them.</p>
    </>
  );
}
