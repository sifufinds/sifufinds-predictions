import { Badge, Card, Check, Field, Flash, PageHeader, Table, Td } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { EDITOR_ROLES, WRITE_ROLES, requireAdmin } from '@/lib/admin';
import { one } from '@/lib/format';
import { createCompetition, updateCompetition, updateSport } from './actions';

export default async function Sports({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, role } = await requireAdmin();
  const [{ data: sports }, { data: comps, error }] = await Promise.all([
    supabase.from('sports').select('id, key, name, model_type, has_draw, active, sort_order').order('sort_order'),
    supabase.from('competitions').select('id, name, country_code, region, tier, featured, active, provider_refs, sports(name)').order('featured', { ascending: false }).order('name').limit(500),
  ]);
  const canSports = WRITE_ROLES.includes(role), canComps = EDITOR_ROLES.includes(role);
  return (
    <>
      <PageHeader title="Sports & competitions" sub="Activate sports once a provider and model support them. Map competitions to provider IDs so fixtures and odds sync." />
      <Flash sp={sp} />
      <Card title="Sports">
        <Table head={['Sport', 'Model', 'Draw', 'Order', 'Active', '']}>
          {(sports ?? []).map((s) => (
            <tr key={s.id}>
              <Td className="font-medium">{s.name} <span className="text-xs text-gray-400">{s.key}</span></Td>
              <Td><Badge tone={s.model_type === 'none' ? 'gray' : 'blue'}>{s.model_type}</Badge></Td>
              <Td>{s.has_draw ? 'Yes' : 'No'}</Td>
              <Td colSpan={3}>
                <form action={updateSport} className="flex items-center gap-3">
                  <input type="hidden" name="id" value={s.id} />
                  <input name="sort_order" type="number" defaultValue={s.sort_order} aria-label="Sort order" className="w-20 rounded border border-gray-300 px-2 py-1" disabled={!canSports} />
                  <Check label="Active" name="active" defaultChecked={s.active} />
                  {canSports ? <SubmitButton small tone="ghost">Save</SubmitButton> : null}
                </form>
                {s.model_type === 'none' ? <div className="mt-1 text-xs text-yellow-700">No model: predictions will not be generated.</div> : null}
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
      {canComps ? (
        <Card title="Add competition">
          <form action={createCompetition} className="grid gap-4 md:grid-cols-4">
            <Field label="Sport" name="sport_id" required options={(sports ?? []).map((s) => [s.id, s.name] as [string, string])} />
            <Field label="Name" name="name" required />
            <Field label="Country code" name="country_code" placeholder="GB" />
            <Field label="Region" name="region" placeholder="Europe" />
            <Field label="Tier" name="tier" type="number" />
            <Field label="ESPN league code (free, no key)" name="espn" placeholder="eng.1" />
            <Field label="API-Football league ID" name="api_football" placeholder="39" />
            <Field label="The Odds API sport key" name="the_odds_api" placeholder="soccer_epl" />
            <div className="flex items-end gap-4"><Check label="Featured" name="featured" /><SubmitButton>Add</SubmitButton></div>
          </form>
        </Card>
      ) : null}
      <Card title={`Competitions (${comps?.length ?? 0})`}>
        {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
        <Table head={['Competition', 'Sport', 'Provider mapping', '']} empty="No competitions yet.">
          {(comps ?? []).map((c) => {
            const refs = (c.provider_refs ?? {}) as Record<string, string>;
            return (
              <tr key={c.id}>
                <Td className="font-medium">{c.name}<div className="text-xs text-gray-500">{[c.country_code, c.region].filter(Boolean).join(' · ')}</div></Td>
                <Td>{one(c.sports as unknown as { name: string })?.name}</Td>
                <Td colSpan={2}>
                  <form action={updateCompetition} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={c.id} />
                    <input name="espn" defaultValue={refs.espn ?? ''} placeholder="ESPN code" aria-label="ESPN league code" className="w-28 rounded border border-gray-300 px-2 py-1 text-xs" disabled={!canComps} />
                    <input name="api_football" defaultValue={refs.api_football ?? ''} placeholder="API-Football ID" aria-label="API-Football league ID" className="w-32 rounded border border-gray-300 px-2 py-1 text-xs" disabled={!canComps} />
                    <input name="the_odds_api" defaultValue={refs.the_odds_api ?? ''} placeholder="Odds API key" aria-label="The Odds API sport key" className="w-40 rounded border border-gray-300 px-2 py-1 text-xs" disabled={!canComps} />
                    <input name="tier" type="number" defaultValue={c.tier ?? ''} placeholder="Tier" aria-label="Tier" className="w-16 rounded border border-gray-300 px-2 py-1 text-xs" disabled={!canComps} />
                    <Check label="Active" name="active" defaultChecked={c.active} />
                    <Check label="Featured" name="featured" defaultChecked={c.featured} />
                    {canComps ? <SubmitButton small tone="ghost">Save</SubmitButton> : null}
                  </form>
                </Td>
              </tr>
            );
          })}
        </Table>
      </Card>
    </>
  );
}
