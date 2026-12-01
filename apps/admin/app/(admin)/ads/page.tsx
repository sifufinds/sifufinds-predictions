import { Badge, Card, Check, Field, Flash, PageHeader, Table, Td } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { WRITE_ROLES, requireAdmin } from '@/lib/admin';
import { dt } from '@/lib/format';
import { saveAd, saveCampaign } from './actions';

const PLACEMENTS = ['home_banner', 'featured_bookmaker', 'sponsored_card', 'sponsored_promotion', 'featured_competition', 'sponsored_content'];
const local = (s?: string | null) => (s ? new Date(s).toISOString().slice(0, 16) : '');

export default async function Ads({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, role } = await requireAdmin();
  const w = WRITE_ROLES.includes(role);
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const [{ data: campaigns, error }, { data: events }, { data: bks }, { data: comps }] = await Promise.all([
    supabase.from('advertising_campaigns').select('*, advertisements(*)').order('created_at', { ascending: false }),
    supabase.from('ad_events').select('advertisement_id, event').gte('created_at', since).limit(20000),
    supabase.from('bookmakers').select('id, name').order('name'),
    supabase.from('competitions').select('id, name').eq('active', true).order('name').limit(300),
  ]);
  const stats: Record<string, { i: number; c: number }> = {};
  for (const e of events ?? []) { const s = (stats[e.advertisement_id] ??= { i: 0, c: 0 }); if (e.event === 'impression') s.i++; else s.c++; }
  const bkOpts: [string, string][] = [['', 'None'], ...(bks ?? []).map((b) => [b.id, b.name] as [string, string])];
  const compOpts: [string, string][] = [['', 'None'], ...(comps ?? []).map((c) => [c.id, c.name] as [string, string])];
  return (
    <>
      <PageHeader title="Advertising" sub="Every placement shows its disclosure label. Ads are restricted to the campaign and ad countries; gambling ads never show where gambling is prohibited." />
      <Flash sp={sp} />
      {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
      {(campaigns ?? []).map((c) => (
        <Card key={c.id}>
          <details>
            <summary className="flex cursor-pointer flex-wrap items-center gap-3">
              <span className="text-base font-semibold">{c.name}</span><span className="text-sm text-gray-500">{c.advertiser}</span><Badge>{c.status}</Badge>
              <span className="text-xs text-gray-500">{dt(c.starts_at)} → {dt(c.ends_at)} · {c.country_codes?.length ? c.country_codes.join(', ') : 'all countries'}</span>
            </summary>
            <CampaignForm c={c} w={w} />
          </details>
          <div className="mt-4">
            <Table head={['Ad', 'Placement', 'Label', 'Countries', 'Impr. (30d)', 'Clicks', 'CTR', 'Active']} empty="No ads in this campaign.">
              {(c.advertisements ?? []).map((a: Ad) => {
                const s = stats[a.id] ?? { i: 0, c: 0 };
                return (
                  <tr key={a.id}>
                    <Td><details><summary className="cursor-pointer font-medium">{a.title}</summary><AdForm a={a} campaignId={c.id} w={w} bkOpts={bkOpts} compOpts={compOpts} /></details></Td>
                    <Td>{a.placement.replace(/_/g, ' ')}</Td><Td><Badge tone="gold">{a.disclosure_label}</Badge></Td><Td className="text-xs">{a.country_codes?.join(', ') || 'Campaign'}</Td>
                    <Td>{s.i}</Td><Td>{s.c}</Td><Td>{s.i ? `${((s.c / s.i) * 100).toFixed(2)}%` : '—'}</Td><Td><Badge>{a.active ? 'active' : 'paused'}</Badge></Td>
                  </tr>
                );
              })}
            </Table>
            {w ? <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-brand">+ Add advertisement</summary><AdForm campaignId={c.id} w bkOpts={bkOpts} compOpts={compOpts} /></details> : null}
          </div>
        </Card>
      ))}
      {!campaigns?.length ? <Card><p className="text-sm text-gray-400">No campaigns yet.</p></Card> : null}
      {w ? <Card title="New campaign"><CampaignForm w /></Card> : null}
    </>
  );
}

type Campaign = { id: string; advertiser: string; name: string; status: string; starts_at: string | null; ends_at: string | null; country_codes: string[]; notes: string | null };
type Ad = { id: string; placement: string; title: string; body: string | null; image_url: string | null; destination_url: string | null; bookmaker_id: string | null; competition_id: string | null; country_codes: string[]; disclosure_label: string; priority: number; active: boolean };

function CampaignForm({ c, w }: { c?: Campaign; w: boolean }) {
  return (
    <form action={saveCampaign} className="mt-3 grid gap-3 md:grid-cols-4">
      {c ? <input type="hidden" name="id" value={c.id} /> : null}
      <Field label="Advertiser" name="advertiser" required defaultValue={c?.advertiser} />
      <Field label="Campaign name" name="name" required defaultValue={c?.name} />
      <Field label="Status" name="status" defaultValue={c?.status ?? 'draft'} options={['draft', 'active', 'paused', 'ended']} />
      <Field label="Countries" name="country_codes" defaultValue={c?.country_codes?.join(', ')} placeholder="Empty = all" />
      <Field label="Starts" name="starts_at" type="datetime-local" defaultValue={local(c?.starts_at)} />
      <Field label="Ends" name="ends_at" type="datetime-local" defaultValue={local(c?.ends_at)} />
      <Field label="Notes" name="notes" defaultValue={c?.notes} />
      {w ? <div className="flex items-end"><SubmitButton small={!!c}>{c ? 'Save campaign' : 'Create campaign'}</SubmitButton></div> : null}
    </form>
  );
}

function AdForm({ a, campaignId, w, bkOpts, compOpts }: { a?: Ad; campaignId: string; w: boolean; bkOpts: [string, string][]; compOpts: [string, string][] }) {
  return (
    <form action={saveAd} className="mt-3 grid gap-3 md:grid-cols-4">
      <input type="hidden" name="campaign_id" value={campaignId} />{a ? <input type="hidden" name="id" value={a.id} /> : null}
      <Field label="Title" name="title" required defaultValue={a?.title} />
      <Field label="Placement" name="placement" required defaultValue={a?.placement} options={PLACEMENTS} />
      <Field label="Disclosure label" name="disclosure_label" required defaultValue={a?.disclosure_label ?? 'Sponsored'} />
      <Field label="Priority" name="priority" type="number" defaultValue={a?.priority ?? 0} />
      <div className="md:col-span-2"><Field label="Body" name="body" rows={2} defaultValue={a?.body} /></div>
      <Field label="Image URL" name="image_url" type="url" defaultValue={a?.image_url} />
      <Field label="Destination URL" name="destination_url" type="url" defaultValue={a?.destination_url} hint="Leave empty to use the bookmaker's tracked link" />
      <Field label="Bookmaker" name="bookmaker_id" defaultValue={a?.bookmaker_id} options={bkOpts} />
      <Field label="Competition" name="competition_id" defaultValue={a?.competition_id} options={compOpts} />
      <Field label="Countries" name="country_codes" defaultValue={a?.country_codes?.join(', ')} placeholder="Empty = campaign countries" />
      <div className="flex items-end gap-3"><Check label="Active" name="active" defaultChecked={a?.active ?? true} />{w ? <SubmitButton small>{a ? 'Save ad' : 'Add ad'}</SubmitButton> : null}</div>
    </form>
  );
}
