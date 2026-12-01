import Link from 'next/link';
import type { ReactNode } from 'react';
import { SubmitButton } from './SubmitButton';

export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-bold text-brand-dark">{title}</h1>{sub ? <p className="mt-1 text-sm text-gray-500">{sub}</p> : null}</div>
      {children}
    </div>
  );
}

export function Flash({ sp }: { sp: Record<string, string | undefined> }) {
  if (sp.error) return <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{sp.error}</div>;
  if (sp.ok) return <div role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{sp.ok}</div>;
  return null;
}

export function Card({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm ${className}`}>
      {title ? <h2 className="mb-4 text-base font-semibold text-gray-900">{title}</h2> : null}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-brand-dark">{value}</div>
      {hint ? <div className="mt-1 text-xs text-gray-400">{hint}</div> : null}
    </div>
  );
}

const TONES: Record<string, string> = {
  green: 'bg-green-100 text-green-800', red: 'bg-red-100 text-red-700', gold: 'bg-yellow-100 text-yellow-800', gray: 'bg-gray-100 text-gray-700', blue: 'bg-blue-100 text-blue-800',
};
const STATUS_TONE: Record<string, string> = {
  published: 'green', active: 'green', won: 'green', sent: 'green', succeeded: 'green', open: 'green', live: 'blue', scheduled: 'blue', approved: 'blue', running: 'blue',
  pending_review: 'gold', draft: 'gold', paused: 'gold', half_won: 'green', half_lost: 'red', sending: 'blue',
  rejected: 'red', lost: 'red', failed: 'red', suspended: 'red', cancelled: 'gray', superseded: 'gray', void: 'gray', ended: 'gray', finished: 'gray', unresolved: 'gray',
};
export function Badge({ children, tone }: { children: ReactNode; tone?: string }) {
  const t = tone ?? STATUS_TONE[String(children)] ?? 'gray';
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${TONES[t]}`}>{String(children).replace(/_/g, ' ')}</span>;
}

export function Table({ head, children, empty = 'No records.' }: { head: ReactNode[]; children: ReactNode; empty?: string }) {
  const rows = Array.isArray(children) ? children.flat().filter(Boolean) : children ? [children] : [];
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200 text-sm">
        <thead><tr>{head.map((h, i) => <th key={i} scope="col" className="whitespace-nowrap px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-gray-100">{rows.length ? children : <tr><td colSpan={head.length} className="px-3 py-6 text-center text-gray-400">{empty}</td></tr>}</tbody>
      </table>
    </div>
  );
}
export const Td = ({ children, className = '', colSpan }: { children?: ReactNode; className?: string; colSpan?: number }) => <td colSpan={colSpan} className={`px-3 py-2 align-top ${className}`}>{children}</td>;

export function Field({ label, name, type = 'text', defaultValue, required, placeholder, hint, options, rows }: {
  label: string; name: string; type?: string; defaultValue?: string | number | null; required?: boolean; placeholder?: string; hint?: string; options?: (string | [string, string])[]; rows?: number;
}) {
  const cls = 'mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30';
  return (
    <label className="block text-sm font-medium text-gray-700">
      {label}{required ? <span className="text-red-600"> *</span> : null}
      {options ? (
        <select name={name} defaultValue={defaultValue ?? ''} required={required} className={cls}>
          {options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}
        </select>
      ) : rows ? (
        <textarea name={name} defaultValue={defaultValue ?? ''} required={required} placeholder={placeholder} rows={rows} className={`${cls} font-mono`} />
      ) : (
        <input name={name} type={type} defaultValue={defaultValue ?? ''} required={required} placeholder={placeholder} step={type === 'number' ? 'any' : undefined} className={cls} />
      )}
      {hint ? <span className="mt-1 block text-xs font-normal text-gray-400">{hint}</span> : null}
    </label>
  );
}

export function Check({ label, name, defaultChecked }: { label: string; name: string; defaultChecked?: boolean }) {
  return <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" name={name} defaultChecked={defaultChecked} className="h-4 w-4 accent-brand" />{label}</label>;
}

/** One-button form posting hidden fields to a server action. */
export function ActionButton({ action, fields, label, tone = 'primary', confirm }: { action: (f: FormData) => Promise<void>; fields: Record<string, string>; label: string; tone?: 'primary' | 'danger' | 'ghost'; confirm?: string }) {
  return (
    <form action={action} className="inline">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <SubmitButton tone={tone} small confirm={confirm}>{label}</SubmitButton>
    </form>
  );
}

export function Filters({ children }: { children: ReactNode }) {
  return <form className="mb-4 flex flex-wrap items-end gap-3 [&_label]:min-w-40">{children}<SubmitButton tone="ghost">Apply</SubmitButton></form>;
}

export function Pager({ page, hasMore, sp }: { page: number; hasMore: boolean; sp: Record<string, string | undefined> }) {
  const q = (p: number) => `?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([k, v]) => v && k !== 'ok' && k !== 'error')) as Record<string, string>, page: String(p) })}`;
  return (
    <div className="mt-4 flex gap-3 text-sm">
      {page > 1 ? <Link className="text-brand underline" href={q(page - 1)}>← Previous</Link> : null}
      {hasMore ? <Link className="text-brand underline" href={q(page + 1)}>Next →</Link> : null}
    </div>
  );
}
