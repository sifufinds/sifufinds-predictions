export function inQuietHours(now: Date, tz: string | null, start: string | null, end: string | null): boolean {
  if (!start || !end) return false;
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: tz || 'UTC', hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
  const cur = hm.replace(':', ''), s = start.slice(0, 5).replace(':', ''), e = end.slice(0, 5).replace(':', '');
  return s <= e ? cur >= s && cur < e : cur >= s || cur < e;
}
