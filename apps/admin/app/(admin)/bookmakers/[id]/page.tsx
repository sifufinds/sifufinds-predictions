import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionButton, Badge, Card, Check, Field, Flash, PageHeader, Table, Td } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { EDITOR_ROLES, WRITE_ROLES, requireAdmin } from '@/lib/admin';
import { dt } from '@/lib/format';
import { removeCountry, saveLink, saveOffer, updateBookmaker, upsertCountry } from '../actions';

const local = (s?: string | null) => (s ? new Date(s).toISOString().slice(0, 16) : '');

export default async function Bookmaker({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { supabase, role } = await requireAdmin();
  const [{ data: b }, { data: countries }, { data: links }, { data: offers }, { count: clicks }] = await Promise.all([
    supabase.from('bookmakers').select('*').eq('id', id).maybeSingle(),
    supabase.from('bookmaker_countries').select('*').eq('bookmaker_id', id).order('country_code'),
    supabase.from('affiliate_links').select('*').eq('bookmaker_id', id).order('country_code').order('priority', { ascending: false }),
    supabase.from('bookmaker_offers').select('*').eq('bookmaker_id', id).order('created_at', { ascending: false }),
    supabase.from('affiliate_clicks').select('id', { count: 'exact', head: true }).eq('bookmaker_id', id).gte('created_at', new Date(Date.now() - 30 * 86400000).toISOString()),
  ]);
  if (!b) notFound();
  const w = WRITE_ROLES.includes(role), e = EDITOR_ROLES.includes(role);
  const linkCountries = new Set((links ?? []).filter((l) => l.active).map((l) => l.country_code));
  return (
    <>
      <PageHeader title={b.name} sub={`${b.slug} · ${clicks ?? 0} affiliate clicks in 30 days`}><Link href="/bookmakers" className="text-sm text-brand underline">← All bookmakers</Link></PageHeader>
      <Flash sp={sp} />
      <Card title="Details">
        <form action={updateBookmaker} className="grid gap-4 md:grid-cols-3">
          <input type="hidden" name="id" value={b.id} />
          <Field label="Name" name="name" required defaultValue={b.name} />
          <Field label="Website URL" name="website_url" type="url" defaultValue={b.website_url} />
          <Field label="Logo URL" name="logo_url" type="url" defaultValue={b.logo_url} />
          <Field label="Welcome bonus (default)" name="welcome_bonus" defaultValue={b.welcome_bonus} />
          <Field label="Terms URL" name="terms_url" type="url" defaultValue={b.terms_url} />
          <Field label="Licence info" name="licence_info" defaultValue={b.licence_info} />
          <Field label="Currencies" name="supported_currencies" defaultValue={(b.supported_currencies ?? []).join(', ')} />
          <Field label="Odds provider keys" name="odds_provider_keys" defaultValue={(b.odds_provider_keys ?? []).join(', ')} />
          <Field label="Sort order" name="sort_order" type="number" defaultValue={b.sort_order} />
          <div className="md:col-span-3"><Field label="Key terms (shown with offers)" name="terms_text" rows={3} defaultValue={b.terms_text} /></div>
          <div className="flex items-end gap-4"><Check label="Active" name="active" defaultChecked={b.active} /><Check label="Featured" name="featured" defaultChecked={b.featured} /></div>
          {w ? <div className="flex items-end"><SubmitButton>Save details</SubmitButton></div> : null}
        </form>
      </Card>

      <Card title="Country availability">
        <Table head={['Country', 'Licensed', 'Licence no.', 'Local bonus', 'Affiliate link', 'Active', '']} empty="Not available in any country yet.">
          {(countries ?? []).map((c) => (
            <tr key={c.country_code}>
              <Td className="font-medium">{c.country_code}</Td><Td>{c.licensed ? 'Yes' : 'No'}</Td><Td>{c.licence_number ?? '—'}</Td><Td>{c.welcome_bonus ?? '—'}</Td>
              <Td>{linkCountries.has(c.country_code) || linkCountries.has(null) ? 'Yes' : <span className="text-yellow-700">Missing</span>}</Td>
              <Td><Badge>{c.active ? 'active' : 'paused'}</Badge></Td>
              <Td>{w ? <ActionButton action={removeCountry} fields={{ bookmaker_id: id, country_code: c.country_code }} label="Remove" tone="ghost" confirm={`Remove ${c.country_code}?`} /> : null}</Td>
            </tr>
          ))}
        </Table>
        {w ? (
          <form action={upsertCountry} className="mt-4 grid gap-3 border-t border-gray-100 pt-4 md:grid-cols-5">
            <input type="hidden" name="bookmaker_id" value={id} />
            <Field label="Country codes" name="country_code" required placeholder="NG, GH" />
            <Field label="Licence number" name="licence_number" />
            <Field label="Local welcome bonus" name="welcome_bonus" />
            <div className="flex items-end gap-3"><Check label="Licensed" name="licensed" defaultChecked /><Check label="Active" name="active" defaultChecked /></div>
            <div className="flex items-end"><SubmitButton>Add / update</SubmitButton></div>
          </form>
        ) : null}
      </Card>

      <Card title="Affiliate links">
        <p className="mb-3 text-xs text-gray-500">Links must be HTTPS. They are resolved server-side by country and campaign and are never sent to the app directly. A link with no country is the fallback.</p>
        <div className="space-y-3">
          {(links ?? []).map((l) => (
            <form key={l.id} action={saveLink} className="grid gap-3 rounded-lg border border-gray-100 p-3 md:grid-cols-6">
              <input type="hidden" name="bookmaker_id" value={id} /><input type="hidden" name="link_id" value={l.id} />
              <div className="md:col-span-2"><Field label="URL" name="url" type="url" required defaultValue={l.url} /></div>
              <Field label="Country" name="country_code" defaultValue={l.country_code} placeholder="All" />
              <Field label="Campaign" name="campaign" defaultValue={l.campaign} />
              <Field label="Priority" name="priority" type="number" defaultValue={l.priority} />
              <Field label="Tracking params (JSON)" name="tracking_params" defaultValue={JSON.stringify(l.tracking_params ?? {})} />
              <div className="flex items-end gap-3"><Check label="Active" name="active" defaultChecked={l.active} />{w ? <SubmitButton small tone="ghost">Save</SubmitButton> : null}</div>
            </form>
          ))}
        </div>
        {w ? (
          <form action={saveLink} className="mt-4 grid gap-3 border-t border-gray-100 pt-4 md:grid-cols-6">
            <input type="hidden" name="bookmaker_id" value={id} />
            <div className="md:col-span-2"><Field label="New affiliate URL" name="url" type="url" required placeholder="https://" /></div>
            <Field label="Country" name="country_code" placeholder="All" />
            <Field label="Campaign" name="campaign" defaultValue="default" />
            <Field label="Priority" name="priority" type="number" defaultValue={0} />
            <Field label="Tracking params (JSON)" name="tracking_params" placeholder='{"subid":"app"}' />
            <div className="flex items-end gap-3"><Check label="Active" name="active" defaultChecked /><SubmitButton>Add link</SubmitButton></div>
          </form>
        ) : null}
      </Card>

      <Card title="Offers">
        <div className="space-y-3">
          {(offers ?? []).map((o) => (
            <details key={o.id} className="rounded-lg border border-gray-100 p-3">
              <summary className="cursor-pointer text-sm font-medium">{o.title} <span className="ml-2 space-x-1">{o.active ? <Badge>active</Badge> : <Badge>paused</Badge>}{o.featured ? <Badge tone="gold">featured</Badge> : null}</span> <span className="text-xs text-gray-500">{o.ends_at ? `ends ${dt(o.ends_at)}` : 'no end date'}</span></summary>
              <OfferForm id={id} o={o} canEdit={e} />
            </details>
          ))}
        </div>
        {e ? <div className="mt-4 border-t border-gray-100 pt-4"><h3 className="mb-2 text-sm font-semibold">New offer</h3><OfferForm id={id} canEdit /></div> : null}
      </Card>
    </>
  );
}

type Offer = { id: string; title: string; description: string | null; terms: string; country_codes: string[]; campaign: string; starts_at: string | null; ends_at: string | null; featured: boolean; active: boolean };
function OfferForm({ id, o, canEdit }: { id: string; o?: Offer; canEdit: boolean }) {
  return (
    <form action={saveOffer} className="mt-3 grid gap-3 md:grid-cols-4">
      <input type="hidden" name="bookmaker_id" value={id} />{o ? <input type="hidden" name="offer_id" value={o.id} /> : null}
      <Field label="Title" name="title" required defaultValue={o?.title} />
      <Field label="Countries" name="country_codes" defaultValue={o?.country_codes?.join(', ')} placeholder="Empty = all available" />
      <Field label="Starts" name="starts_at" type="datetime-local" defaultValue={local(o?.starts_at)} />
      <Field label="Ends" name="ends_at" type="datetime-local" defaultValue={local(o?.ends_at)} />
      <div className="md:col-span-2"><Field label="Description" name="description" rows={2} defaultValue={o?.description} /></div>
      <div className="md:col-span-2"><Field label="Terms (required, shown to users)" name="terms" rows={2} required defaultValue={o?.terms} /></div>
      <Field label="Campaign" name="campaign" defaultValue={o?.campaign ?? 'offer'} />
      <div className="flex items-end gap-3"><Check label="Active" name="active" defaultChecked={o?.active ?? true} /><Check label="Featured" name="featured" defaultChecked={o?.featured} /></div>
      {canEdit ? <div className="flex items-end"><SubmitButton small={!!o}>{o ? 'Save offer' : 'Add offer'}</SubmitButton></div> : null}
    </form>
  );
}
