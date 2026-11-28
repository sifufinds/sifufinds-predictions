import { Card, Field, Filters, Flash, PageHeader, Stat, Table, Td } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { WRITE_ROLES, requireAdmin } from '@/lib/admin';
import { dt, one } from '@/lib/format';
import { addConversion } from './actions';

type N = { name: string };
const tally = <T,>(rows: T[], key: (r: T) => string) => Object.entries(rows.reduce<Record<string, number>>((m, r) => { const k = key(r); m[k] = (m[k] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);

export default async function Affiliates({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, role } = await requireAdmin();
  const days = Math.min(365, Math.max(1, Number(sp.days ?? 30)));
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const [{ data: clicks, error }, { data: conv }, { data: bks }] = await Promise.all([
    supabase.from('affiliate_clicks').select('id, created_at, country_code, campaign, source_type, platform, user_id, bookmakers(name)').gte('created_at', since).order('created_at', { ascending: false }).limit(5000),
    supabase.from('affiliate_conversions').select('id, event, amount, currency, external_ref, occurred_at, reported_at, source, bookmakers(name)').gte('reported_at', since).order('reported_at', { ascending: false }).limit(500),
    supabase.from('bookmakers').select('id, name').order('name'),
  ]);
  const c = clicks ?? [];
  const regs = (conv ?? []).filter((x) => x.event === 'registration').length;
  const ftd = (conv ?? []).filter((x) => x.event === 'first_deposit').length;
  const revenue = (conv ?? []).filter((x) => x.event === 'revenue').reduce<Record<string, number>>((m, x) => { m[x.currency ?? '?'] = (m[x.currency ?? '?'] ?? 0) + Number(x.amount ?? 0); return m; }, {});
  return (
    <>
      <PageHeader title="Affiliates" sub="Clicks are recorded by the redirect function. Conversions come from partner reports." />
      <Flash sp={sp} />
      <Filters><Field label="Period (days)" name="days" type="number" defaultValue={days} /></Filters>
      {error ? <p className="text-sm text-red-600">{error.message}</p> : null}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Clicks" value={c.length} hint={c.length >= 5000 ? 'Showing first 5,000' : undefined} />
        <Stat label="Registrations" value={regs} hint={c.length ? `${((regs / c.length) * 100).toFixed(1)}% of clicks` : undefined} />
        <Stat label="First deposits" value={ftd} />
        <Stat label="Reported revenue" value={Object.entries(revenue).map(([k, v]) => `${v.toFixed(2)} ${k}`).join(' · ') || '—'} />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        {([['By bookmaker', tally(c, (r) => one(r.bookmakers as unknown as N)?.name ?? '?')], ['By country', tally(c, (r) => r.country_code ?? 'Unknown')], ['By source', tally(c, (r) => `${r.source_type ?? 'other'} · ${r.platform ?? '?'}`)]] as const).map(([t, rows]) => (
          <Card key={t} title={t}><Table head={['', 'Clicks']}>{rows.slice(0, 12).map(([k, n]) => <tr key={k}><Td>{k}</Td><Td>{n}</Td></tr>)}</Table></Card>
        ))}
      </div>
      <Card title="Conversions">
        <Table head={['Reported', 'Bookmaker', 'Event', 'Amount', 'Reference', 'Source']} empty="No conversions reported in this period.">
          {(conv ?? []).map((x) => <tr key={x.id}><Td>{dt(x.reported_at)}</Td><Td>{one(x.bookmakers as unknown as N)?.name}</Td><Td>{x.event}</Td><Td>{x.amount != null ? `${x.amount} ${x.currency ?? ''}` : '—'}</Td><Td>{x.external_ref ?? '—'}</Td><Td>{x.source}</Td></tr>)}
        </Table>
        {WRITE_ROLES.includes(role) ? (
          <form action={addConversion} className="mt-4 grid gap-3 border-t border-gray-100 pt-4 md:grid-cols-4">
            <Field label="Bookmaker" name="bookmaker_id" required options={(bks ?? []).map((b) => [b.id, b.name] as [string, string])} />
            <Field label="Event" name="event" required options={['registration', 'first_deposit', 'deposit', 'revenue']} />
            <Field label="Amount" name="amount" type="number" />
            <Field label="Currency" name="currency" placeholder="GBP" />
            <Field label="Partner reference" name="external_ref" />
            <Field label="Click ID (optional)" name="click_id" />
            <Field label="Occurred at" name="occurred_at" type="datetime-local" />
            <div className="flex items-end"><SubmitButton>Record conversion</SubmitButton></div>
          </form>
        ) : null}
      </Card>
      <Card title="Recent clicks">
        <Table head={['Time', 'Bookmaker', 'Country', 'Campaign', 'Source', 'Platform', 'Signed in']}>
          {c.slice(0, 50).map((r) => <tr key={r.id}><Td>{dt(r.created_at)}</Td><Td>{one(r.bookmakers as unknown as N)?.name}</Td><Td>{r.country_code ?? '—'}</Td><Td>{r.campaign ?? '—'}</Td><Td>{r.source_type ?? '—'}</Td><Td>{r.platform ?? '—'}</Td><Td>{r.user_id ? 'Yes' : 'No'}</Td></tr>)}
        </Table>
      </Card>
    </>
  );
}
