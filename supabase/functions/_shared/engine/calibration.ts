// GENERATED from packages/engine/src/calibration.ts by scripts/sync-engine.mjs. Do not edit.
/** Calibration, scoring rules and confidence classification derived from measured model performance. */

export interface GradedForecast { probability: number; won: boolean }

export function brierScore(f: GradedForecast[]): number {
  if (!f.length) return NaN;
  return f.reduce((s, x) => s + (x.probability - (x.won ? 1 : 0)) ** 2, 0) / f.length;
}

export function logLoss(f: GradedForecast[]): number {
  if (!f.length) return NaN;
  const eps = 1e-12;
  return -f.reduce((s, x) => s + Math.log(Math.min(1 - eps, Math.max(eps, x.won ? x.probability : 1 - x.probability))), 0) / f.length;
}

export interface CalibrationBin { lower: number; upper: number; count: number; meanPredicted: number; observedRate: number }

export function reliabilityBins(f: GradedForecast[], bins = 10): CalibrationBin[] {
  const out: CalibrationBin[] = [];
  for (let b = 0; b < bins; b++) {
    const lower = b / bins, upper = (b + 1) / bins;
    const inBin = f.filter((x) => x.probability >= lower && (b === bins - 1 ? x.probability <= upper : x.probability < upper));
    out.push({
      lower, upper, count: inBin.length,
      meanPredicted: inBin.length ? inBin.reduce((s, x) => s + x.probability, 0) / inBin.length : (lower + upper) / 2,
      observedRate: inBin.length ? inBin.filter((x) => x.won).length / inBin.length : NaN,
    });
  }
  return out;
}

/** Expected calibration error (count-weighted |predicted - observed|). */
export function expectedCalibrationError(bins: CalibrationBin[]): number {
  const n = bins.reduce((s, b) => s + b.count, 0);
  if (!n) return NaN;
  return bins.reduce((s, b) => s + (b.count ? (b.count / n) * Math.abs(b.meanPredicted - b.observedRate) : 0), 0);
}

/**
 * Maps a raw model probability onto its historically observed hit rate,
 * shrunk toward the raw value when the bin has few graded predictions.
 */
export function calibrate(prob: number, bins: CalibrationBin[], shrinkage = 50): { probability: number; sample: number } {
  const bin = bins.find((b) => prob >= b.lower && prob <= b.upper);
  if (!bin || !bin.count || Number.isNaN(bin.observedRate)) return { probability: prob, sample: 0 };
  const w = bin.count / (bin.count + shrinkage);
  const adjusted = prob + w * (bin.observedRate - bin.meanPredicted);
  return { probability: Math.min(0.99, Math.max(0.01, adjusted)), sample: bin.count };
}

export type ConfidenceCategory = 'high' | 'medium' | 'low' | 'unrated';

export interface ConfidenceThresholds {
  /** Minimum graded predictions in the calibration bin before any rating is given. */
  minSample: number;
  /** Maximum allowed |predicted-observed| gap in the bin. */
  maxCalibrationGap: number;
  highProbability: number; mediumProbability: number;
  highDataQuality: number; mediumDataQuality: number;
}

export const DEFAULT_THRESHOLDS: ConfidenceThresholds = {
  minSample: 30, maxCalibrationGap: 0.08, highProbability: 0.65, mediumProbability: 0.5, highDataQuality: 0.75, mediumDataQuality: 0.5,
};

/**
 * Confidence is a function of measured calibration, not opinion: a bin with too
 * few graded predictions or poor historical calibration is "unrated".
 */
export function classifyConfidence(calibratedProb: number, bin: CalibrationBin | undefined, dataQuality: number, t: ConfidenceThresholds = DEFAULT_THRESHOLDS): ConfidenceCategory {
  if (!bin || bin.count < t.minSample || Number.isNaN(bin.observedRate)) return 'unrated';
  if (Math.abs(bin.meanPredicted - bin.observedRate) > t.maxCalibrationGap) return 'low';
  if (calibratedProb >= t.highProbability && dataQuality >= t.highDataQuality) return 'high';
  if (calibratedProb >= t.mediumProbability && dataQuality >= t.mediumDataQuality) return 'medium';
  return 'low';
}

export function findBin(prob: number, bins: CalibrationBin[]): CalibrationBin | undefined {
  return bins.find((b) => prob >= b.lower && prob <= b.upper);
}
