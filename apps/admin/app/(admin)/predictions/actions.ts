'use server';
import { EDITOR_ROLES, check, run, str } from '@/lib/admin';

const NEXT: Record<string, string[]> = { approved: ['pending_review'], published: ['pending_review', 'approved'], rejected: ['pending_review', 'approved'], superseded: ['published'] };

export async function setPredictionStatus(form: FormData) {
  const ids = form.getAll('id').map(String).filter(Boolean);
  const status = str(form, 'status')!;
  await run('/predictions', EDITOR_ROLES, async ({ supabase, user }) => {
    if (!NEXT[status]) throw new Error('Unknown status');
    if (!ids.length) throw new Error('Select at least one prediction');
    const rows = check(await supabase.from('predictions').update({ status, reviewed_by: user.id }).in('id', ids).in('status', NEXT[status]).select('id'));
    if (!rows?.length) throw new Error(`No predictions could move to ${status}`);
    return `${rows.length} prediction(s) ${status.replace('_', ' ')}`;
  });
}
