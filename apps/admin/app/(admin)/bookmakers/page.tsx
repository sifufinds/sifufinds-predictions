import Link from 'next/link';
import { Badge, Card, Check, Field, Flash, PageHeader, Table, Td } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { WRITE_ROLES, requireAdmin } from '@/lib/admin';
import { createBookmaker } from './actions';

export default async function Bookmakers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, role } = await requireAdmin();
  const { data, error } = await supabase.from('bookmakers')
    .select('id, slug, name, featured, active, sort_order, welcome_bonus, bookmaker_countries(country_code, active), affiliate_links(id, active), bookmaker_offers(id, active)')
    .order('sort_order').order('name');
  return (
    <>
      <PageHeader title="Bookmakers" sub="Country availability, affiliate links and offers. Users only see bookmakers available in their country; links go through the tracked redirect." />
      <Flash sp={sp} />
      <Card>
        {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
        <Table head={['Bookmaker', 'Countries', 'Affiliate links', 'Offers', 'Order', 'Status']} empty="No bookmakers yet.">
          {(data ?? []).map((b) => {
            const cs = (b.bookmaker_countries ?? []).filter((c) => c.active);
            return (
              <tr key={b.id}>
                <Td><Link href={`/bookmakers/${b.id}`} className="font-medium text-brand underline">{b.name}</Link><div className="text-xs text-gray-500">{b.slug}</div></Td>
                <Td className="max-w-xs text-xs">{cs.length ? cs.map((c) => c.country_code).join(', ') : <span className="text-yellow-700">None: hidden from every user</span>}</Td>
                <Td>{(b.affiliate_links ?? []).filter((l) => l.active).length}</Td>
                <Td>{(b.bookmaker_offers ?? []).filter((o) => o.active).length}</Td>
                <Td>{b.sort_order}</Td>
                <Td className="space-x-1"><Badge>{b.active ? 'active' : 'paused'}</Badge>{b.featured ? <Badge tone="gold">featured</Badge> : null}</Td>
              </tr>
            );
          })}
        </Table>
      </Card>
      {WRITE_ROLES.includes(role) ? (
        <Card title="Add bookmaker">
          <form action={createBookmaker} className="grid gap-4 md:grid-cols-3">
            <Field label="Name" name="name" required />
            <Field label="Slug" name="slug" required placeholder="bet9ja" />
            <Field label="Website URL" name="website_url" type="url" placeholder="https://" />
            <Field label="Logo URL" name="logo_url" type="url" placeholder="https://" />
            <Field label="Welcome bonus (default)" name="welcome_bonus" />
            <Field label="Terms URL" name="terms_url" type="url" placeholder="https://" />
            <Field label="Licence info" name="licence_info" />
            <Field label="Currencies" name="supported_currencies" placeholder="NGN, GHS" />
            <Field label="Odds provider keys" name="odds_provider_keys" placeholder="williamhill, betway" hint="Bookmaker keys used by the odds provider" />
            <Field label="Sort order" name="sort_order" type="number" defaultValue={100} />
            <div className="flex items-end gap-4"><Check label="Active" name="active" defaultChecked /><Check label="Featured" name="featured" /></div>
            <div className="flex items-end"><SubmitButton>Create</SubmitButton></div>
          </form>
        </Card>
      ) : null}
    </>
  );
}
