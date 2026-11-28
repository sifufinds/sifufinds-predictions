import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.45.4';

export async function runJob<T extends Record<string, unknown>>(db: SupabaseClient, job: string, fn: () => Promise<T>): Promise<T> {
  const { data: run } = await db.from('job_runs').insert({ job, status: 'running' }).select('id').single();
  try {
    const details = await fn();
    await db.from('job_runs').update({ status: 'succeeded', finished_at: new Date().toISOString(), details }).eq('id', run!.id);
    return details;
  } catch (e) {
    await db.from('job_runs').update({ status: 'failed', finished_at: new Date().toISOString(), details: { error: String(e) } }).eq('id', run!.id);
    throw e;
  }
}

/** Fetch wrapper that records every provider call in api_logs and the integration's health columns. */
export function loggedFetch(db: SupabaseClient, integration: string) {
  return async (url: string, init: RequestInit = {}, endpointLabel?: string): Promise<Response> => {
    const started = Date.now();
    const endpoint = endpointLabel ?? new URL(url).pathname;
    let res: Response | null = null;
    let error: string | null = null;
    try {
      res = await fetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(20_000) });
      if (!res.ok) error = `HTTP ${res.status}`;
      return res;
    } catch (e) {
      error = String(e);
      throw e;
    } finally {
      const ok = !error;
      await db.from('api_logs').insert({ integration_key: integration, endpoint, status_code: res?.status ?? null, ok, duration_ms: Date.now() - started, error });
      await db.from('api_integrations').update(ok ? { last_success_at: new Date().toISOString() } : { last_error_at: new Date().toISOString(), last_error: error }).eq('key', integration);
    }
  };
}

export async function recordProviderError(db: SupabaseClient, integration: string, endpoint: string, error: string) {
  await db.from('api_logs').insert({ integration_key: integration, endpoint, ok: false, error });
  await db.from('api_integrations').update({ last_error_at: new Date().toISOString(), last_error: error }).eq('key', integration);
}
