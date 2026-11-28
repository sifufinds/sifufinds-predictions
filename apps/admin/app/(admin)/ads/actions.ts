'use server';
import { WRITE_ROLES, bool, check, list, num, run, str } from '@/lib/admin';

const iso = (v: string | null) => (v ? new Date(v).toISOString() : null);

export async function saveCampaign(form: FormData) {
  await run('/ads', WRITE_ROLES, async ({ supabase }) => {
    const row = { advertiser: str(form, 'advertiser')!, name: str(form, 'name')!, status: str(form, 'status') ?? 'draft', starts_at: iso(str(form, 'starts_at')), ends_at: iso(str(form, 'ends_at')), country_codes: list(form, 'country_codes'), notes: str(form, 'notes') };
    const id = str(form, 'id');
    check(id ? await supabase.from('advertising_campaigns').update(row).eq('id', id) : await supabase.from('advertising_campaigns').insert(row));
    return 'Campaign saved';
  });
}

export async function saveAd(form: FormData) {
  await run('/ads', WRITE_ROLES, async ({ supabase }) => {
    const dest = str(form, 'destination_url');
    if (dest && !dest.startsWith('https://')) throw new Error('Destination URL must start with https://');
    const label = str(form, 'disclosure_label') ?? 'Sponsored';
    if (!/sponsor|advert|\bad\b|promot|partner/i.test(label)) throw new Error('Disclosure label must clearly say Sponsored, Advertisement, Promoted or Partner');
    const row = {
      campaign_id: str(form, 'campaign_id')!, placement: str(form, 'placement')!, title: str(form, 'title')!, body: str(form, 'body'), image_url: str(form, 'image_url'), destination_url: dest,
      bookmaker_id: str(form, 'bookmaker_id'), competition_id: str(form, 'competition_id'), country_codes: list(form, 'country_codes'), disclosure_label: label, priority: num(form, 'priority') ?? 0, active: bool(form, 'active'),
    };
    if (!row.destination_url && !row.bookmaker_id) throw new Error('Set a destination URL or a bookmaker (bookmaker links go through the tracked redirect)');
    const id = str(form, 'id');
    check(id ? await supabase.from('advertisements').update(row).eq('id', id) : await supabase.from('advertisements').insert(row));
    return 'Advertisement saved';
  });
}
