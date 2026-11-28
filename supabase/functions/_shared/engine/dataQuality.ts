// GENERATED from packages/engine/src/dataQuality.ts by scripts/sync-engine.mjs. Do not edit.
/** Data sufficiency gate: no prediction is produced when the inputs cannot support it. */

export interface DataInputs {
  homeMatches: number;
  awayMatches: number;
  hasOdds: boolean;
  hasXg: boolean;
  hasLineups: boolean;
  hasInjuries: boolean;
  hasH2H: boolean;
  /** Age of the newest match in the training data, in days. */
  dataAgeDays: number;
}

export interface DataQuality { score: number; sufficient: boolean; missing: string[]; reasons: string[] }

export const MIN_MATCHES = 6;

export function assessDataQuality(d: DataInputs, minMatches = MIN_MATCHES): DataQuality {
  const missing: string[] = [], reasons: string[] = [];
  const hist = Math.min(1, Math.min(d.homeMatches, d.awayMatches) / 15);
  if (!d.hasOdds) missing.push('bookmaker odds');
  if (!d.hasXg) missing.push('expected goals');
  if (!d.hasLineups) missing.push('confirmed line-ups');
  if (!d.hasInjuries) missing.push('injury/suspension report');
  if (!d.hasH2H) missing.push('head-to-head history');
  const freshness = d.dataAgeDays <= 21 ? 1 : d.dataAgeDays <= 60 ? 0.6 : 0.2;
  const score = 0.45 * hist + 0.15 * freshness + 0.1 * +d.hasOdds + 0.1 * +d.hasXg + 0.08 * +d.hasLineups + 0.07 * +d.hasInjuries + 0.05 * +d.hasH2H;
  if (d.homeMatches < minMatches || d.awayMatches < minMatches) reasons.push(`fewer than ${minMatches} recent matches for one or both sides`);
  if (d.dataAgeDays > 120) reasons.push('no recent match data');
  return { score: Math.round(score * 100) / 100, sufficient: reasons.length === 0, missing, reasons };
}
