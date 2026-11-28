'use server';
import { EDITOR_ROLES, WRITE_ROLES, bool, check, invokeJob, json, num, run, str } from '@/lib/admin';

const JOBS: Record<string, { fn: string; body: Record<string, unknown>; roles: typeof WRITE_ROLES }> = {
  'fixtures-upcoming': { fn: 'sync-fixtures', body: { mode: 'upcoming' }, roles: WRITE_ROLES },
  'fixtures-live': { fn: 'sync-fixtures', body: { mode: 'live' }, roles: WRITE_ROLES },
  'fixtures-results': { fn: 'sync-fixtures', body: { mode: 'results' }, roles: WRITE_ROLES },
  'team-news': { fn: 'sync-fixtures', body: { mode: 'team_news' }, roles: WRITE_ROLES },
  odds: { fn: 'sync-odds', body: {}, roles: WRITE_ROLES },
  predictions: { fn: 'generate-predictions', body: { days: 3 }, roles: EDITOR_ROLES },
  settle: { fn: 'settle-results', body: {}, roles: WRITE_ROLES },
  notifications: { fn: 'send-notifications', body: {}, roles: EDITOR_ROLES },
};

export async function runJob(form: FormData) {
  const job = JOBS[str(form, 'job') ?? ''];
  await run('/integrations', job?.roles ?? WRITE_ROLES, async () => {
    if (!job) throw new Error('Unknown job');
    const out = await invokeJob(job.fn, job.body);
    return `${job.fn} finished: ${out.slice(0, 200)}`;
  });
}

export async function updateIntegration(form: FormData) {
  await run('/integrations', WRITE_ROLES, async ({ supabase }) => {
    const config = json(form, 'config');
    if (JSON.stringify(config).match(/"(api_?key|token|password|secret_value)"\s*:/i)) throw new Error('Never store secret values in config; provider keys are fixed Supabase secrets (API_FOOTBALL_KEY, THE_ODDS_API_KEY)');
    check(await supabase.from('api_integrations').update({ enabled: bool(form, 'enabled'), daily_request_limit: num(form, 'daily_request_limit'), config }).eq('key', str(form, 'key')!));
    return 'Integration updated';
  });
}
