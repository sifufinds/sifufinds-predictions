import { revalidatePath } from 'next/cache';
import { redirect, unstable_rethrow } from 'next/navigation';
import { createClient, SUPABASE_URL } from './supabase/server';

export type Role = 'super_admin' | 'admin' | 'editor' | 'analyst';
export const WRITE_ROLES: Role[] = ['super_admin', 'admin'];
export const EDITOR_ROLES: Role[] = ['super_admin', 'admin', 'editor'];

/** Resolves the signed-in admin or redirects. Access control itself is enforced by RLS on every query. */
export async function requireAdmin(roles?: Role[]) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data } = await supabase.from('admin_users').select('role').eq('user_id', user.id).maybeSingle();
  const { data: me } = await supabase.from('users').select('status').eq('id', user.id).maybeSingle();
  const role = me?.status === 'active' ? (data?.role as Role | undefined) : undefined;
  if (!role) redirect('/login?error=This account does not have admin access');
  if (roles && !roles.includes(role)) throw new Error('Your role does not allow this action');
  return { supabase, user, role };
}

/** Body of a server action: role check, error capture into ?error=, revalidation, success flash. */
export async function run(path: string, roles: Role[], fn: (ctx: Awaited<ReturnType<typeof requireAdmin>>) => Promise<string | { ok: string; to: string } | void>): Promise<never> {
  let msg: string | { ok: string; to: string } | void;
  try {
    msg = await fn(await requireAdmin(roles));
  } catch (e) {
    unstable_rethrow(e);
    redirect(`${path}?error=${encodeURIComponent((e as Error).message)}`);
  }
  revalidatePath(path);
  if (msg && typeof msg === 'object') redirect(`${msg.to}?ok=${encodeURIComponent(msg.ok)}`);
  redirect(`${path}?ok=${encodeURIComponent(msg || 'Saved')}`);
}

export function check<T>(res: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (res.error) throw new Error(res.error.message);
  return res.data as NonNullable<T>;
}

export const str = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' && v.trim() ? v.trim() : null; };
export const num = (f: FormData, k: string) => { const v = str(f, k); return v == null ? null : Number(v); };
export const bool = (f: FormData, k: string) => f.get(k) === 'on' || f.get(k) === 'true';
export const list = (f: FormData, k: string) => (str(f, k) ?? '').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean);
export const json = (f: FormData, k: string) => { const v = str(f, k); if (!v) return {}; try { return JSON.parse(v); } catch { throw new Error(`${k} must be valid JSON`); } };

/** Invokes a job Edge Function with the admin's own access token (functions verify admin role server-side). */
export async function invokeJob(name: string, body: unknown = {}) {
  const supabase = await createClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Session expired');
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: 'POST', headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store',
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${name} failed (${res.status}): ${text.slice(0, 300)}`);
  return text;
}
