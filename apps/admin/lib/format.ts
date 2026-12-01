export const dt = (s?: string | null) => (s ? new Date(s).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC' : '—');
export const pct = (n?: number | string | null, d = 1) => (n == null ? '—' : `${(Number(n) * 100).toFixed(d)}%`);
export const odds = (n?: number | string | null) => (n == null ? '—' : Number(n).toFixed(2));
export const fixed = (n?: number | string | null, d = 2) => (n == null ? '—' : Number(n).toFixed(d));
export const one = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? x[0] ?? null : x ?? null);
