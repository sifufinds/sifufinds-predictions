export type PerfRow = { id: string; published_at: string; market: string; confidence: string; probability: number; odds_at_publish: number | null; sport: string; settlement: string };

const WIN: Record<string, number> = { won: 1, half_won: 0.5, lost: 0, half_lost: 0, void: 0 };

/** Level 1-unit stakes at publication odds. Voids return the stake; half results settle half the stake. */
export function profitOf(r: PerfRow): number | null {
  if (r.odds_at_publish == null || !(r.settlement in WIN)) return null;
  const o = Number(r.odds_at_publish);
  switch (r.settlement) {
    case 'won': return o - 1;
    case 'half_won': return (o - 1) / 2;
    case 'lost': return -1;
    case 'half_lost': return -0.5;
    default: return 0;
  }
}

export function summarise(rows: PerfRow[]) {
  const settled = rows.filter((r) => r.settlement in WIN);
  const decided = settled.filter((r) => r.settlement !== 'void');
  const staked = settled.filter((r) => r.odds_at_publish != null && r.settlement !== 'void');
  const profit = settled.reduce((s, r) => s + (profitOf(r) ?? 0), 0);
  const hits = decided.reduce((s, r) => s + WIN[r.settlement], 0);
  const brier = decided.length ? decided.reduce((s, r) => s + (Number(r.probability) - (WIN[r.settlement] >= 0.5 ? 1 : 0)) ** 2, 0) / decided.length : null;
  return {
    total: rows.length, settled: settled.length, unresolved: rows.length - settled.length,
    hitRate: decided.length ? hits / decided.length : null,
    avgProbability: decided.length ? decided.reduce((s, r) => s + Number(r.probability), 0) / decided.length : null,
    brier, profit: staked.length ? profit : null, roi: staked.length ? profit / staked.length : null,
  };
}

export function calibration(rows: PerfRow[], width = 0.1) {
  const decided = rows.filter((r) => r.settlement in WIN && r.settlement !== 'void');
  const out: { label: string; count: number; predicted: number | null; actual: number | null }[] = [];
  for (let lo = 0; lo < 1; lo += width) {
    const hi = lo + width;
    const b = decided.filter((r) => Number(r.probability) >= lo && (Number(r.probability) < hi || (hi >= 1 && Number(r.probability) <= 1)));
    if (!b.length) continue;
    out.push({ label: `${Math.round(lo * 100)}–${Math.round(hi * 100)}%`, count: b.length, predicted: b.reduce((s, r) => s + Number(r.probability), 0) / b.length, actual: b.reduce((s, r) => s + WIN[r.settlement], 0) / b.length });
  }
  return out;
}
