'use server';
import { WRITE_ROLES, check, run, str } from '@/lib/admin';

export async function saveSetting(form: FormData) {
  await run('/settings', WRITE_ROLES, async ({ supabase, user }) => {
    const key = str(form, 'key')!;
    let value: unknown;
    try { value = JSON.parse(str(form, 'value') ?? 'null'); } catch { throw new Error(`${key}: value must be valid JSON (wrap text in double quotes)`); }
    check(await supabase.from('app_settings').update({ value, updated_at: new Date().toISOString(), updated_by: user.id }).eq('key', key));
    return `${key} saved`;
  });
}

export async function setModelActive(form: FormData) {
  await run('/settings', WRITE_ROLES, async ({ supabase }) => {
    const id = str(form, 'id')!;
    const m = check(await supabase.from('model_versions').select('sport_key, name').eq('id', id).single());
    check(await supabase.from('model_versions').update({ active: false }).eq('sport_key', m.sport_key).eq('name', m.name).neq('id', id));
    check(await supabase.from('model_versions').update({ active: true }).eq('id', id));
    return 'Model version activated';
  });
}
