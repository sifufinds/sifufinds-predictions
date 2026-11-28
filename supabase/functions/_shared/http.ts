import { adminClient, userClient } from './supabase.ts';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', ...headers } });

/** Provider base URLs are admin-editable, so only HTTPS URLs on the provider's own hosts are used (keys are never sent elsewhere). */
export function providerBase(url: string | null | undefined, hosts: string[]): string | undefined {
  if (!url) return undefined;
  const u = new URL(url);
  if (u.protocol !== 'https:' || !hosts.includes(u.hostname)) throw new HttpError(400, `base_url host ${u.hostname} is not an allowed provider host`);
  return url.replace(/\/$/, '');
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Scheduled jobs: accept the service-role key or the CRON_SECRET header, or an authenticated admin. */
export async function requireJobAuth(req: Request, adminRoles = ['super_admin', 'admin']): Promise<{ actor: string | null }> {
  const auth = req.headers.get('Authorization') ?? '';
  const cron = Deno.env.get('CRON_SECRET');
  if (cron && req.headers.get('x-cron-secret') === cron) return { actor: null };
  const token = auth.replace(/^Bearer\s+/i, '');
  if (token && token === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) return { actor: null };
  const { data } = await userClient(req).auth.getUser();
  if (!data.user) throw new HttpError(401, 'unauthorised');
  const { data: admin } = await adminClient().from('admin_users').select('role').eq('user_id', data.user.id).maybeSingle();
  const { data: me } = await adminClient().from('users').select('status').eq('id', data.user.id).maybeSingle();
  if (!admin || !adminRoles.includes(admin.role) || me?.status !== 'active') throw new HttpError(403, 'forbidden');
  return { actor: data.user.id };
}

export async function requireVerifiedUser(req: Request) {
  const { data } = await userClient(req).auth.getUser();
  if (!data.user) throw new HttpError(401, 'unauthorised');
  if (!data.user.email_confirmed_at) throw new HttpError(403, 'email not verified');
  const { data: active } = await userClient(req).rpc('is_active_user');
  if (active !== true) throw new HttpError(403, 'account is not active or profile is incomplete');
  return data.user;
}

export function handler(fn: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
      return await fn(req);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: e instanceof Error ? e.message : 'internal error' }, 500);
    }
  };
}
