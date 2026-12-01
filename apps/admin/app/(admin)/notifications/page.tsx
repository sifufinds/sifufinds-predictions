import { ActionButton, Badge, Card, Field, Flash, PageHeader, Table, Td } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { EDITOR_ROLES, requireAdmin } from '@/lib/admin';
import { dt } from '@/lib/format';
import { createNotification, sendDueNow, setNotificationStatus } from './actions';

const CATEGORIES = ['announcement', 'daily_best', 'accumulators', 'upcoming', 'prediction_updates', 'team_news', 'odds_movements', 'results', 'promotions', 'sponsored', 'telegram'];

export default async function Notifications({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, role } = await requireAdmin();
  const e = EDITOR_ROLES.includes(role);
  const { data, error } = await supabase.from('notifications').select('id, category, title, body, audience, scheduled_at, status, sent_at, recipients, error, created_at').order('created_at', { ascending: false }).limit(100);
  return (
    <>
      <PageHeader title="Notifications" sub="Push notifications respect each user's category preferences, quiet hours and the daily cap. Promotional and sponsored pushes only reach users who opted in.">
        {e ? <form action={sendDueNow}><SubmitButton tone="ghost">Send due notifications now</SubmitButton></form> : null}
      </PageHeader>
      <Flash sp={sp} />
      {e ? (
        <Card title="New notification">
          <form action={createNotification} className="grid gap-3 md:grid-cols-4">
            <Field label="Category" name="category" required options={CATEGORIES} />
            <div className="md:col-span-2"><Field label="Title (max 120)" name="title" required /></div>
            <Field label="Countries" name="countries" placeholder="Empty = all eligible users" />
            <div className="md:col-span-2"><Field label="Body (max 500)" name="body" rows={2} required /></div>
            <Field label="Open route in app" name="route" placeholder="/predictions" />
            <Field label="Send at" name="scheduled_at" type="datetime-local" hint="Empty = next send run" />
            <Field label="Save as" name="status" options={[['draft', 'Draft'], ['scheduled', 'Scheduled']]} />
            <div className="flex items-end"><SubmitButton>Save</SubmitButton></div>
          </form>
        </Card>
      ) : null}
      <Card>
        {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
        <Table head={['Created', 'Notification', 'Category', 'Audience', 'Scheduled', 'Status', 'Recipients', '']} empty="No notifications yet.">
          {(data ?? []).map((n) => (
            <tr key={n.id}>
              <Td className="whitespace-nowrap">{dt(n.created_at)}</Td>
              <Td><div className="font-medium">{n.title}</div><div className="max-w-md text-xs text-gray-500">{n.body}</div>{n.error ? <div className="text-xs text-red-600">{n.error}</div> : null}</Td>
              <Td>{n.category.replace(/_/g, ' ')}</Td>
              <Td className="text-xs">{(n.audience as { countries?: string[] })?.countries?.join(', ') || 'All'}</Td>
              <Td>{dt(n.scheduled_at)}</Td>
              <Td><Badge>{n.status}</Badge>{n.sent_at ? <div className="text-xs text-gray-500">{dt(n.sent_at)}</div> : null}</Td>
              <Td>{n.recipients}</Td>
              <Td className="space-x-1 whitespace-nowrap">
                {e && n.status === 'draft' ? <ActionButton action={setNotificationStatus} fields={{ id: n.id, status: 'scheduled' }} label="Schedule" /> : null}
                {e && ['draft', 'scheduled'].includes(n.status) ? <ActionButton action={setNotificationStatus} fields={{ id: n.id, status: 'cancelled' }} label="Cancel" tone="ghost" /> : null}
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}
