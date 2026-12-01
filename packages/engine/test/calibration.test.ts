import { describe, expect, it } from 'vitest';
import { brierScore, calibrate, classifyConfidence, expectedCalibrationError, logLoss, reliabilityBins } from '../src/calibration.ts';
import { rng } from './helpers.ts';

describe('calibration', () => {
  const r = rng(11);
  const perfect = Array.from({ length: 5000 }, () => { const p = r(); return { probability: p, won: r() < p }; });
  const overconfident = perfect.map((f) => ({ probability: f.probability > 0.5 ? Math.min(0.99, f.probability + 0.15) : Math.max(0.01, f.probability - 0.15), won: f.won }));
  it('a calibrated forecaster has lower ECE and Brier than an overconfident one', () => {
    const eceA = expectedCalibrationError(reliabilityBins(perfect)), eceB = expectedCalibrationError(reliabilityBins(overconfident));
    expect(eceA).toBeLessThan(0.03);
    expect(eceB).toBeGreaterThan(eceA);
    expect(brierScore(perfect)).toBeLessThan(brierScore(overconfident));
    expect(logLoss(perfect)).toBeLessThan(logLoss(overconfident));
  });
  it('calibrate pulls overconfident probabilities toward observed rates', () => {
    const bins = reliabilityBins(overconfident);
    const c = calibrate(0.9, bins);
    expect(c.probability).toBeLessThan(0.9);
    expect(c.sample).toBeGreaterThan(0);
  });
  it('confidence requires a track record', () => {
    const bins = reliabilityBins(perfect);
    expect(classifyConfidence(0.75, undefined, 0.9)).toBe('unrated');
    expect(classifyConfidence(0.75, { ...bins[7]!, count: 3 }, 0.9)).toBe('unrated');
    expect(classifyConfidence(0.75, bins[7]!, 0.9)).toBe('high');
    expect(classifyConfidence(0.75, bins[7]!, 0.3)).toBe('low');
    expect(classifyConfidence(0.75, { ...bins[7]!, observedRate: 0.5 }, 0.9)).toBe('low');
  });
});
