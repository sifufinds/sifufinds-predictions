import { ActionButton, Badge, Card, Field, Filters, Flash, PageHeader, Pager, Table, Td } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { WRITE_ROLES, requireAdmin } from '@/lib/admin';
import { dt, one } from '@/lib/format';
import { setAdminRole, setUserStatus } from './actions';

const PAGE = 50;
type Profile = { first_name: string; last_name: string; country_code: string | null; date_of_birth: string; marketing_consent: boolean; terms_version: string; phone_e164: string | null; telegram_username: string | null };

export default async function Users({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, role, user: me } = await requireAdmin();
  const page = Math.max(1, Number(sp.page ?? 1));
  let q = supabase.from('users').select('id, email, email_verified_at, status, created_at, last_seen_at, user_profiles!inner(first_name, last_name, country_code, date_of_birth, marketing_consent, terms_version, phone_e164, telegram_username)')
    .order('created_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE);
  if (sp.q) q = q.ilike('email', `%${sp.q.replace(/[%_]/g, '')}%`);
  if (sp.status) q = q.eq('status', sp.status);
  if (sp.marketing === 'yes') q = q.eq('user_profiles.marketing_consent', true);
  if (sp.marketing === 'no') q = q.eq('user_profiles.marketing_consent', false);
  if (sp.verified === 'yes') q = q.not('email_verified_at', 'is', null);
  if (sp.verified === 'no') q = q.is('email_verified_at', null);
  const [{ data, error }, { data: admins }] = await Promise.all([q, role === 'super_admin' ? supabase.from('admin_users').select('user_id, role') : Promise.resolve({ data: [] as { user_id: string; role: string }[] })]);
  const adminRole = new Map((admins ?? []).map((a) => [a.user_id, a.role]));
  const w = WRITE_ROLES.includes(role);
  const rows = (data ?? []).slice(0, PAGE);
  return (
    <>
      <PageHeader title="Users" sub="Registered app users. Personal data is only visible to admins; account deletion is self-service in the app." />
      <Flash sp={sp} />
      <Card>
        <Filters>
          <Field label="Email contains" name="q" defaultValue={sp.q} />
          <Field label="Status" name="status" defaultValue={sp.status} options={[['', 'All'], 'active', 'suspended']} />
          <Field label="Verified" name="verified" defaultValue={sp.verified} options={[['', 'All'], ['yes', 'Verified'], ['no', 'Unverified']]} />
          <Field label="Offers" name="marketing" defaultValue={sp.marketing} options={[['', 'All'], ['yes', 'Opted in'], ['no', 'Not opted in']]} />
        </Filters>
        {w ? <p className="mb-3 text-sm"><a href="/users/export" className="font-medium text-brand underline">Download opted-in contacts (CSV)</a> <span className="text-gray-500">Only verified, active users who ticked the offers box. Use it for SMS, WhatsApp, Telegram and email promotions; remove anyone who unsubscribes.</span></p> : null}
        {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
        <Table head={['User', 'Country', 'Verified', 'Joined', 'Last seen', 'Marketing', 'Status', role === 'super_admin' ? 'Admin role' : '', '']} empty="No users found.">
          {rows.map((u) => {
            const p = one(u.user_profiles as unknown as Profile);
            return (
              <tr key={u.id}>
                <Td><div className="font-medium">{p ? `${p.first_name} ${p.last_name}` : '—'}</div><div className="text-xs text-gray-500">{u.email}</div>{p?.phone_e164 ? <div className="text-xs text-gray-500">{p.phone_e164}{p.telegram_username ? ` · @${p.telegram_username}` : ''}</div> : null}</Td>
                <Td>{p?.country_code ?? '—'}</Td>
                <Td>{u.email_verified_at ? <Badge tone="green">verified</Badge> : <Badge tone="gold">pending</Badge>}</Td>
                <Td className="whitespace-nowrap">{dt(u.created_at)}</Td>
                <Td className="whitespace-nowrap">{dt(u.last_seen_at)}</Td>
                <Td>{p?.marketing_consent ? 'Opted in' : 'No'}</Td>
                <Td><Badge>{u.status}</Badge></Td>
                <Td>
                  {role === 'super_admin' ? (
                    <form action={setAdminRole} className="flex items-center gap-1">
                      <input type="hidden" name="id" value={u.id} />
                      <select name="role" defaultValue={adminRole.get(u.id) ?? ''} aria-label="Admin role" disabled={u.id === me.id} className="rounded border border-gray-300 px-1 py-0.5 text-xs">
                        <option value="">None</option><option value="analyst">analyst</option><option value="editor">editor</option><option value="admin">admin</option><option value="super_admin">super admin</option>
                      </select>
                      {u.id !== me.id ? <SubmitButton small tone="ghost">Set</SubmitButton> : null}
                    </form>
                  ) : null}
                </Td>
                <Td>{w && u.id !== me.id ? (u.status === 'active'
                  ? <ActionButton action={setUserStatus} fields={{ id: u.id, status: 'suspended' }} label="Suspend" tone="danger" confirm={`Suspend ${u.email}? They will lose access to predictions.`} />
                  : <ActionButton action={setUserStatus} fields={{ id: u.id, status: 'active' }} label="Reactivate" />) : null}</Td>
              </tr>
            );
          })}
        </Table>
        <Pager page={page} hasMore={(data ?? []).length > PAGE} sp={sp} />
      </Card>
    </>
  );
}
