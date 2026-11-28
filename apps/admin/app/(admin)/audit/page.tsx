import { Card, Field, Filters, PageHeader, Pager, Table, Td } from '@/components/ui';
import { requireAdmin } from '@/lib/admin';
import { dt } from '@/lib/format';

const PAGE = 50;

function changed(before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  if (!before || !after) return Object.keys(after ?? before ?? {});
  return Object.keys({ ...before, ...after }).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
}

export default async function Audit({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, role } = await requireAdmin();
  if (!['super_admin', 'admin'].includes(role)) return <><PageHeader title="Audit log" /><Card><p className="text-sm text-gray-500">Only admins can view the audit log.</p></Card></>;
  const page = Math.max(1, Number(sp.page ?? 1));
  let q = supabase.from('admin_audit_logs').select('id, actor_id, action, entity_type, entity_id, before, after, created_at').order('created_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE);
  if (sp.entity) q = q.eq('entity_type', sp.entity);
  if (sp.action) q = q.eq('action', sp.action);
  if (sp.id) q = q.eq('entity_id', sp.id);
  const { data, error } = await q;
  const rows = (data ?? []).slice(0, PAGE);
  const actors = [...new Set(rows.map((r) => r.actor_id).filter(Boolean))] as string[];
  const { data: users } = actors.length ? await supabase.from('users').select('id, email').in('id', actors) : { data: [] };
  const email = new Map((users ?? []).map((u) => [u.id, u.email]));
  return (
    <>
      <PageHeader title="Audit log" sub="Every admin change to configuration, content, bookmakers, ads and predictions is recorded by database triggers and cannot be edited." />
      <Card>
        <Filters>
          <Field label="Entity" name="entity" defaultValue={sp.entity} placeholder="predictions" />
          <Field label="Action" name="action" defaultValue={sp.action} options={[['', 'All'], 'insert', 'update', 'delete']} />
          <Field label="Entity ID" name="id" defaultValue={sp.id} />
        </Filters>
        {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
        <Table head={['Time', 'Actor', 'Action', 'Entity', 'Changed fields']} empty="No audit entries.">
          {rows.map((r) => {
            const fields = changed(r.before as Record<string, unknown> | null, r.after as Record<string, unknown> | null);
            return (
              <tr key={r.id}>
                <Td className="whitespace-nowrap">{dt(r.created_at)}</Td>
                <Td className="text-xs">{r.actor_id ? email.get(r.actor_id) ?? r.actor_id : 'system'}</Td>
                <Td>{r.action}</Td>
                <Td>{r.entity_type}<div className="font-mono text-xs text-gray-500">{r.entity_id}</div></Td>
                <Td>
                  <details><summary className="cursor-pointer text-xs">{fields.slice(0, 6).join(', ')}{fields.length > 6 ? ` +${fields.length - 6}` : ''}</summary>
                    <div className="mt-2 grid gap-2 md:grid-cols-2">
                      <pre className="max-h-64 overflow-auto rounded bg-red-50 p-2 text-xs">{JSON.stringify(r.before, null, 2)}</pre>
                      <pre className="max-h-64 overflow-auto rounded bg-green-50 p-2 text-xs">{JSON.stringify(r.after, null, 2)}</pre>
                    </div>
                  </details>
                </Td>
              </tr>
            );
          })}
        </Table>
        <Pager page={page} hasMore={(data ?? []).length > PAGE} sp={sp} />
      </Card>
    </>
  );
}
