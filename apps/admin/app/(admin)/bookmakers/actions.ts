'use server';
import { EDITOR_ROLES, WRITE_ROLES, bool, check, json, list, num, run, str } from '@/lib/admin';

const httpsOrNull = (v: string | null, label: string) => {
  if (v && !/^https:\/\//.test(v)) throw new Error(`${label} must start with https://`);
  return v;
};

function bookmakerFields(form: FormData) {
  return {
    name: str(form, 'name')!,
    logo_url: httpsOrNull(str(form, 'logo_url'), 'Logo URL'),
    website_url: httpsOrNull(str(form, 'website_url'), 'Website URL'),
    welcome_bonus: str(form, 'welcome_bonus'),
    terms_url: httpsOrNull(str(form, 'terms_url'), 'Terms URL'),
    terms_text: str(form, 'terms_text'),
    licence_info: str(form, 'licence_info'),
    supported_currencies: list(form, 'supported_currencies'),
    odds_provider_keys: (str(form, 'odds_provider_keys') ?? '').split(',').map((x) => x.trim()).filter(Boolean),
    sort_order: num(form, 'sort_order') ?? 100,
    featured: bool(form, 'featured'),
    active: bool(form, 'active'),
  };
}

export async function createBookmaker(form: FormData) {
  await run('/bookmakers', WRITE_ROLES, async ({ supabase }) => {
    const slug = str(form, 'slug')?.toLowerCase();
    if (!slug || !/^[a-z0-9-]+$/.test(slug)) throw new Error('Slug must use lowercase letters, numbers and dashes');
    const row = check(await supabase.from('bookmakers').insert({ slug, ...bookmakerFields(form) }).select('id').single());
    return { ok: 'Bookmaker created', to: `/bookmakers/${row.id}` };
  });
}

export async function updateBookmaker(form: FormData) {
  const id = str(form, 'id')!;
  await run(`/bookmakers/${id}`, WRITE_ROLES, async ({ supabase }) => {
    check(await supabase.from('bookmakers').update({ ...bookmakerFields(form), updated_at: new Date().toISOString() }).eq('id', id));
    return 'Bookmaker updated';
  });
}

export async function upsertCountry(form: FormData) {
  const id = str(form, 'bookmaker_id')!;
  await run(`/bookmakers/${id}`, WRITE_ROLES, async ({ supabase }) => {
    const codes = list(form, 'country_code');
    if (!codes.length) throw new Error('Country code is required');
    check(await supabase.from('bookmaker_countries').upsert(codes.map((country_code) => ({
      bookmaker_id: id, country_code, licensed: bool(form, 'licensed'), licence_number: str(form, 'licence_number'), welcome_bonus: str(form, 'welcome_bonus'), active: bool(form, 'active'),
    }))));
    return `Availability saved for ${codes.join(', ')}`;
  });
}

export async function removeCountry(form: FormData) {
  const id = str(form, 'bookmaker_id')!;
  await run(`/bookmakers/${id}`, WRITE_ROLES, async ({ supabase }) => {
    check(await supabase.from('bookmaker_countries').delete().eq('bookmaker_id', id).eq('country_code', str(form, 'country_code')!));
    return 'Country removed';
  });
}

export async function saveLink(form: FormData) {
  const id = str(form, 'bookmaker_id')!;
  await run(`/bookmakers/${id}`, WRITE_ROLES, async ({ supabase }) => {
    const url = httpsOrNull(str(form, 'url'), 'Affiliate URL');
    if (!url) throw new Error('Affiliate URL is required');
    const row = { bookmaker_id: id, country_code: str(form, 'country_code')?.toUpperCase() ?? null, campaign: str(form, 'campaign') ?? 'default', url, tracking_params: json(form, 'tracking_params'), priority: num(form, 'priority') ?? 0, active: bool(form, 'active') };
    const linkId = str(form, 'link_id');
    check(linkId ? await supabase.from('affiliate_links').update(row).eq('id', linkId) : await supabase.from('affiliate_links').insert(row));
    return 'Affiliate link saved';
  });
}

export async function saveOffer(form: FormData) {
  const id = str(form, 'bookmaker_id')!;
  await run(`/bookmakers/${id}`, EDITOR_ROLES, async ({ supabase }) => {
    const row = {
      bookmaker_id: id, title: str(form, 'title')!, description: str(form, 'description'), terms: str(form, 'terms')!, country_codes: list(form, 'country_codes'), campaign: str(form, 'campaign') ?? 'offer',
      starts_at: str(form, 'starts_at') ? new Date(str(form, 'starts_at')!).toISOString() : null, ends_at: str(form, 'ends_at') ? new Date(str(form, 'ends_at')!).toISOString() : null,
      featured: bool(form, 'featured'), active: bool(form, 'active'),
    };
    if (!row.terms) throw new Error('Offer terms are required');
    const offerId = str(form, 'offer_id');
    check(offerId ? await supabase.from('bookmaker_offers').update(row).eq('id', offerId) : await supabase.from('bookmaker_offers').insert(row));
    return 'Offer saved';
  });
}
