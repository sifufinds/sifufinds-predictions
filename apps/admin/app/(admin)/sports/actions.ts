'use server';
import { EDITOR_ROLES, WRITE_ROLES, bool, check, num, run, str } from '@/lib/admin';

export async function updateSport(form: FormData) {
  await run('/sports', WRITE_ROLES, async ({ supabase }) => {
    check(await supabase.from('sports').update({ active: bool(form, 'active'), sort_order: num(form, 'sort_order') ?? 100 }).eq('id', str(form, 'id')!));
    return 'Sport updated';
  });
}

export async function updateCompetition(form: FormData) {
  await run('/sports', EDITOR_ROLES, async ({ supabase }) => {
    const id = str(form, 'id')!;
    const cur = check(await supabase.from('competitions').select('provider_refs').eq('id', id).single());
    const refs = { ...(cur.provider_refs as Record<string, string>) };
    for (const k of ['espn', 'api_football', 'the_odds_api']) { const v = str(form, k); if (v) refs[k] = v; else delete refs[k]; }
    check(await supabase.from('competitions').update({ active: bool(form, 'active'), featured: bool(form, 'featured'), tier: num(form, 'tier'), provider_refs: refs }).eq('id', id));
    return 'Competition updated';
  });
}

export async function createCompetition(form: FormData) {
  await run('/sports', EDITOR_ROLES, async ({ supabase }) => {
    const refs: Record<string, string> = {};
    for (const k of ['espn', 'api_football', 'the_odds_api']) { const v = str(form, k); if (v) refs[k] = v; }
    check(await supabase.from('competitions').insert({ sport_id: str(form, 'sport_id')!, name: str(form, 'name')!, country_code: str(form, 'country_code')?.toUpperCase() ?? null, region: str(form, 'region'), tier: num(form, 'tier'), featured: bool(form, 'featured'), provider_refs: refs }));
    return 'Competition added. It will sync on the next fixture run.';
  });
}
