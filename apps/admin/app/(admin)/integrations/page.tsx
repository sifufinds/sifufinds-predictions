import { ActionButton, Badge, Card, Check, Field, Filters, Flash, PageHeader, Table, Td } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { EDITOR_ROLES, WRITE_ROLES, requireAdmin } from '@/lib/admin';
import { dt } from '@/lib/format';
import { runJob, updateIntegration } from './actions';

const JOBS: [string, string, boolean][] = [
  ['fixtures-upcoming', 'Sync upcoming fixtures', false], ['fixtures-live', 'Sync live scores', false], ['fixtures-results', 'Sync results', false], ['team-news', 'Sync team news', false],
  ['odds', 'Sync odds', false], ['predictions', 'Generate predictions', true], ['settle', 'Settle results', false], ['notifications', 'Send due notifications', true],
];

export default async function Integrations({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, role } = await requireAdmin();
  const w = WRITE_ROLES.includes(role), e = EDITOR_ROLES.includes(role);
  let logs = supabase.from('api_logs').select('id, integration_key, endpoint, status_code, ok, duration_ms, error, created_at').order('created_at', { ascending: false }).limit(100);
  if (sp.integration) logs = logs.eq('integration_key', sp.integration);
  if (sp.failed === 'yes') logs = logs.eq('ok', false);
  const since = new Date(Date.now() - 86400000).toISOString();
  const [{ data: ints, error }, { data: jobs }, { data: log }, { data: today }] = await Promise.all([
    supabase.from('api_integrations').select('*').order('kind'),
    supabase.from('job_runs').select('id, job, status, started_at, finished_at, details').order('started_at', { ascending: false }).limit(50),
    logs,
    supabase.from('api_logs').select('integration_key, ok').gte('created_at', since).limit(20000),
  ]);
  const usage: Record<string, { n: number; failed: number }> = {};
  for (const l of today ?? []) { const u = (usage[l.integration_key] ??= { n: 0, failed: 0 }); u.n++; if (!l.ok) u.failed++; }
  return (
    <>
      <PageHeader title="Integrations & jobs" sub="Provider keys live only in Supabase secrets. Config holds non-secret options only (leagues, regions, markets)." />
      <Flash sp={sp} />
      <Card title="Run a job now">
        <div className="flex flex-wrap gap-2">
          {JOBS.map(([k, label, editorOk]) => (w || (editorOk && e)) ? <ActionButton key={k} action={runJob} fields={{ job: k }} label={label} tone="ghost" /> : null)}
        </div>
        <p className="mt-2 text-xs text-gray-400">Jobs also run on the pg_cron schedule. A job fails with a clear error when its provider key is not configured.</p>
      </Card>
      <Card title="Providers">
        {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
        <div className="space-y-3">
          {(ints ?? []).map((i) => {
            const u = usage[i.key];
            const failing = i.last_error_at && (!i.last_success_at || i.last_error_at > i.last_success_at);
            return (
              <details key={i.key} className="rounded-lg border border-gray-100 p-3">
                <summary className="flex cursor-pointer flex-wrap items-center gap-3 text-sm">
                  <span className="font-semibold">{i.name}</span><Badge tone="gray">{i.kind}</Badge><Badge tone={i.enabled ? 'green' : 'gray'}>{i.enabled ? 'enabled' : 'disabled'}</Badge>
                  {failing ? <Badge tone="red">failing</Badge> : null}
                  <span className="text-xs text-gray-500">24h: {u?.n ?? 0} requests{u?.failed ? `, ${u.failed} failed` : ''}{i.daily_request_limit ? ` / ${i.daily_request_limit} daily limit` : ''} · last success {dt(i.last_success_at)}</span>
                </summary>
                {failing ? <p className="mt-2 text-xs text-red-600">{dt(i.last_error_at)}: {i.last_error}</p> : null}
                <form action={updateIntegration} className="mt-3 grid gap-3 md:grid-cols-4">
                  <input type="hidden" name="key" value={i.key} />
                  <div className="md:col-span-2"><Field label="Config (JSON)" name="config" rows={4} defaultValue={JSON.stringify(i.config, null, 2)} /></div>
                  <Field label="Daily request limit" name="daily_request_limit" type="number" defaultValue={i.daily_request_limit} />
                  <div className="flex items-end gap-3"><Check label="Enabled" name="enabled" defaultChecked={i.enabled} />{w ? <SubmitButton small>Save</SubmitButton> : null}</div>
                </form>
              </details>
            );
          })}
        </div>
      </Card>
      <Card title="Job runs">
        <Table head={['Job', 'Status', 'Started', 'Duration', 'Details']} empty="No job runs yet.">
          {(jobs ?? []).map((j) => (
            <tr key={j.id}>
              <Td className="font-medium">{j.job}</Td><Td><Badge>{j.status}</Badge></Td><Td className="whitespace-nowrap">{dt(j.started_at)}</Td>
              <Td>{j.finished_at ? `${((new Date(j.finished_at).getTime() - new Date(j.started_at).getTime()) / 1000).toFixed(1)}s` : '—'}</Td>
              <Td><code className="block max-w-xl truncate text-xs text-gray-600" title={JSON.stringify(j.details)}>{JSON.stringify(j.details)}</code></Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="API logs">
        <Filters>
          <Field label="Integration" name="integration" defaultValue={sp.integration} options={[['', 'All'], ...(ints ?? []).map((i) => [i.key, i.name] as [string, string])]} />
          <Field label="Only failures" name="failed" defaultValue={sp.failed} options={[['', 'No'], ['yes', 'Yes']]} />
        </Filters>
        <Table head={['Time', 'Integration', 'Endpoint', 'Status', 'Duration', 'Error']} empty="No API calls logged.">
          {(log ?? []).map((l) => (
            <tr key={l.id}><Td className="whitespace-nowrap">{dt(l.created_at)}</Td><Td>{l.integration_key}</Td><Td><code className="text-xs">{l.endpoint}</code></Td>
              <Td><Badge tone={l.ok ? 'green' : 'red'}>{String(l.status_code ?? (l.ok ? 'ok' : 'error'))}</Badge></Td><Td>{l.duration_ms != null ? `${l.duration_ms} ms` : '—'}</Td><Td className="max-w-sm text-xs text-red-600">{l.error ?? ''}</Td></tr>
          ))}
        </Table>
      </Card>
    </>
  );
}
