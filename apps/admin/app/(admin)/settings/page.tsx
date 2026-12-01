import { ActionButton, Badge, Card, Flash, PageHeader, Table, Td } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { WRITE_ROLES, requireAdmin } from '@/lib/admin';
import { dt } from '@/lib/format';
import { saveSetting, setModelActive } from './actions';

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, role } = await requireAdmin();
  const w = WRITE_ROLES.includes(role);
  const [{ data: settings, error }, { data: models }] = await Promise.all([
    supabase.from('app_settings').select('*').order('key'),
    supabase.from('model_versions').select('id, sport_key, name, version, active, trained_at, training_matches, params, notes').order('sport_key').order('trained_at', { ascending: false }),
  ]);
  return (
    <>
      <PageHeader title="Settings & models" sub="Public settings are readable by the app. Values are JSON: wrap text in double quotes." />
      <Flash sp={sp} />
      <Card title="App settings">
        {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
        <div className="divide-y divide-gray-100">
          {(settings ?? []).map((s) => (
            <form key={s.key} action={saveSetting} className="grid items-start gap-3 py-3 md:grid-cols-[16rem_1fr_auto]">
              <input type="hidden" name="key" value={s.key} />
              <div><div className="font-mono text-sm font-semibold">{s.key}</div><div className="text-xs text-gray-500">{s.description}</div><div className="mt-1">{s.is_public ? <Badge tone="blue">public</Badge> : <Badge tone="gray">server only</Badge>} <span className="text-xs text-gray-400">updated {dt(s.updated_at)}</span></div></div>
              <textarea name="value" aria-label={s.key} defaultValue={JSON.stringify(s.value, null, typeof s.value === 'object' ? 2 : 0)} rows={typeof s.value === 'object' ? 3 : 1} disabled={!w} className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-xs" />
              {w ? <SubmitButton small tone="ghost">Save</SubmitButton> : <span />}
            </form>
          ))}
        </div>
      </Card>
      <Card title="Model versions">
        <Table head={['Sport', 'Model', 'Version', 'Trained', 'Matches', 'Parameters', 'Active', '']} empty="No model versions yet. The generator registers its model version on first run.">
          {(models ?? []).map((m) => (
            <tr key={m.id}>
              <Td>{m.sport_key}</Td><Td>{m.name}</Td><Td>{m.version}</Td><Td>{dt(m.trained_at)}</Td><Td>{m.training_matches ?? '—'}</Td>
              <Td><code className="block max-w-sm truncate text-xs" title={JSON.stringify(m.params)}>{JSON.stringify(m.params)}</code></Td>
              <Td>{m.active ? <Badge tone="green">active</Badge> : '—'}</Td>
              <Td>{w && !m.active ? <ActionButton action={setModelActive} fields={{ id: m.id }} label="Activate" tone="ghost" confirm="Activate this version? New predictions will use it." /> : null}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}
