'use server';
import { EDITOR_ROLES, check, invokeJob, list, run, str } from '@/lib/admin';

export async function createNotification(form: FormData) {
  await run('/notifications', EDITOR_ROLES, async ({ supabase, user }) => {
    const when = str(form, 'scheduled_at');
    const status = str(form, 'status') === 'scheduled' ? 'scheduled' : 'draft';
    const countries = list(form, 'countries');
    const route = str(form, 'route');
    check(await supabase.from('notifications').insert({
      category: str(form, 'category')!, title: str(form, 'title')!, body: str(form, 'body')!, status, created_by: user.id,
      scheduled_at: when ? new Date(when).toISOString() : status === 'scheduled' ? new Date().toISOString() : null,
      audience: countries.length ? { countries } : {}, data: route ? { route } : {},
    }));
    return status === 'scheduled' ? 'Notification scheduled' : 'Draft saved';
  });
}

export async function setNotificationStatus(form: FormData) {
  await run('/notifications', EDITOR_ROLES, async ({ supabase }) => {
    const status = str(form, 'status')!;
    if (!['scheduled', 'cancelled'].includes(status)) throw new Error('Invalid status');
    const from = status === 'scheduled' ? ['draft'] : ['draft', 'scheduled'];
    const patch: Record<string, unknown> = { status };
    if (status === 'scheduled') {
      const cur = check(await supabase.from('notifications').select('scheduled_at').eq('id', str(form, 'id')!).single());
      if (!cur.scheduled_at || Date.parse(cur.scheduled_at) < Date.now()) patch.scheduled_at = new Date().toISOString();
    }
    const rows = check(await supabase.from('notifications').update(patch).eq('id', str(form, 'id')!).in('status', from).select('id'));
    if (!rows?.length) throw new Error('Notification is no longer editable');
    return status === 'scheduled' ? 'Scheduled' : 'Cancelled';
  });
}

export async function sendDueNow() {
  await run('/notifications', EDITOR_ROLES, async () => {
    const out = JSON.parse(await invokeJob('send-notifications'));
    return `Send run finished: ${out.sent ?? 0} notification(s) sent`;
  });
}
