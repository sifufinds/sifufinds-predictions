export interface PerfRow { id: string; published_at: string; market: string; confidence: string; probability: number; odds_at_publish: number | null; sport: string; settlement: string; kickoff_at: string }
export interface PerfSummary { settled: number; won: number; lost: number; void: number; hitRate: number | null; staked: number; profit: number; roi: number | null; brier: number | null; avgProbability: number | null }

const WIN = new Set(['won', 'half_won']), LOSE = new Set(['lost', 'half_lost']);

/** Level-stakes (1 unit) profit using odds captured at publication. Voids/pushes are excluded from hit rate and stake. */
export function summarise(rows: PerfRow[]): PerfSummary {
  let won = 0, lost = 0, voided = 0, staked = 0, profit = 0, brierSum = 0, probSum = 0, graded = 0;
  for (const r of rows) {
    if (r.settlement === 'unresolved') continue;
    const p = Number(r.probability), o = r.odds_at_publish != null ? Number(r.odds_at_publish) : null;
    if (r.settlement === 'void' || r.settlement === 'push') { voided++; continue; }
    const half = r.settlement.startsWith('half');
    const outcome = WIN.has(r.settlement) ? 1 : 0;
    if (WIN.has(r.settlement)) won++; else if (LOSE.has(r.settlement)) lost++;
    graded++; brierSum += (p - outcome) ** 2; probSum += p;
    if (o) {
      staked += 1;
      if (r.settlement === 'won') profit += o - 1;
      else if (r.settlement === 'lost') profit -= 1;
      else if (half && WIN.has(r.settlement)) profit += (o - 1) / 2;
      else if (half) profit -= 0.5;
    }
  }
  return { settled: won + lost + voided, won, lost, void: voided, hitRate: graded ? won / graded : null, staked, profit, roi: staked ? profit / staked : null, brier: graded ? brierSum / graded : null, avgProbability: graded ? probSum / graded : null };
}

/** Calibration: predicted vs observed hit rate per 10% bucket. */
export function calibration(rows: PerfRow[]) {
  const bins = Array.from({ length: 10 }, (_, i) => ({ from: i / 10, to: (i + 1) / 10, n: 0, wins: 0, prob: 0 }));
  for (const r of rows) {
    if (!WIN.has(r.settlement) && !LOSE.has(r.settlement)) continue;
    const b = bins[Math.min(9, Math.floor(Number(r.probability) * 10))];
    b.n++; b.prob += Number(r.probability); if (WIN.has(r.settlement)) b.wins++;
  }
  return bins.filter((b) => b.n).map((b) => ({ ...b, predicted: b.prob / b.n, observed: b.wins / b.n }));
}

export function groupBy<K extends keyof PerfRow>(rows: PerfRow[], key: K) {
  const m = new Map<string, PerfRow[]>();
  for (const r of rows) m.set(String(r[key]), [...(m.get(String(r[key])) ?? []), r]);
  return [...m.entries()].map(([k, v]) => ({ key: k, ...summarise(v) })).sort((a, b) => b.settled - a.settled);
}
