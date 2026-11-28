'use server';
import { WRITE_ROLES, check, run, str } from '@/lib/admin';

export async function setUserStatus(form: FormData) {
  await run('/users', WRITE_ROLES, async ({ supabase, user }) => {
    const id = str(form, 'id')!, status = str(form, 'status')!;
    if (!['active', 'suspended'].includes(status)) throw new Error('Invalid status');
    if (id === user.id) throw new Error('You cannot change your own status');
    check(await supabase.from('users').update({ status }).eq('id', id));
    return status === 'suspended' ? 'User suspended' : 'User reactivated';
  });
}

export async function setAdminRole(form: FormData) {
  await run('/users', ['super_admin'], async ({ supabase, user }) => {
    const id = str(form, 'id')!, role = str(form, 'role');
    if (id === user.id) throw new Error('You cannot change your own admin role');
    if (!role) { check(await supabase.from('admin_users').delete().eq('user_id', id)); return 'Admin access removed'; }
    if (!['super_admin', 'admin', 'editor', 'analyst'].includes(role)) throw new Error('Invalid role');
    check(await supabase.from('admin_users').upsert({ user_id: id, role, created_by: user.id }));
    return `Role set to ${role}`;
  });
}
