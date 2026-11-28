// GENERATED from packages/engine/src/backtest.ts by scripts/sync-engine.mjs. Do not edit.
/** Walk-forward backtest: every forecast uses only data available before kickoff. */
import { fitGoalModel, expectedGoals, toMs, type GoalModel, type MatchRecord } from './poisson.ts';
import { footballMarkets, gradeScore } from './markets.ts';
import { brierScore, logLoss, reliabilityBins, expectedCalibrationError, type CalibrationBin, type GradedForecast } from './calibration.ts';

export interface BacktestOptions {
  /** Matches to skip before forecasting starts (model warm-up). */
  warmup?: number;
  /** Refit the model every N days. */
  refitDays?: number;
  markets?: string[];
  minTeamMatches?: number;
}

export interface MarketBacktest { market: string; forecasts: number; brier: number; logLoss: number; ece: number; bins: CalibrationBin[] }
export interface BacktestReport { forecasts: number; brier: number; logLoss: number; ece: number; bins: CalibrationBin[]; byMarket: MarketBacktest[] }

export function backtestFootball(history: MatchRecord[], o: BacktestOptions = {}): BacktestReport {
  const ms = [...history].sort((a, b) => toMs(a.date) - toMs(b.date));
  const warmup = o.warmup ?? Math.min(100, Math.floor(ms.length / 3));
  const refitMs = (o.refitDays ?? 7) * 86_400_000;
  const markets = new Set(o.markets ?? ['1X2', 'OU', 'BTTS', 'DC']);
  const minTeam = o.minTeamMatches ?? 6;
  const all: GradedForecast[] = [];
  const perMarket: Record<string, GradedForecast[]> = {};
  let model: GoalModel | null = null, fittedAt = -Infinity;
  const played: Record<string, number> = {};
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i]!, t = toMs(m.date);
    if (i >= warmup && (played[m.home] ?? 0) >= minTeam && (played[m.away] ?? 0) >= minTeam) {
      if (!model || t - fittedAt >= refitMs) {
        model = fitGoalModel(ms.slice(0, i).filter((x) => toMs(x.date) < t), { asOf: t - 1 });
        fittedAt = t;
      }
      if (model.teams[m.home] && model.teams[m.away]) {
        const xg = expectedGoals(model, m.home, m.away);
        for (const { selection, probability } of footballMarkets(xg.home, xg.away, model.rho)) {
          if (!markets.has(selection.market)) continue;
          const g = gradeScore(selection, m.homeGoals, m.awayGoals);
          if (g === 'void' || g === null) continue;
          const f = { probability: probability.win / (1 - probability.push || 1), won: g === 'won' };
          all.push(f);
          (perMarket[selection.market] ??= []).push(f);
        }
      }
    }
    played[m.home] = (played[m.home] ?? 0) + 1;
    played[m.away] = (played[m.away] ?? 0) + 1;
  }
  const bins = reliabilityBins(all);
  return {
    forecasts: all.length, brier: brierScore(all), logLoss: logLoss(all), ece: expectedCalibrationError(bins), bins,
    byMarket: Object.entries(perMarket).map(([market, f]) => {
      const b = reliabilityBins(f);
      return { market, forecasts: f.length, brier: brierScore(f), logLoss: logLoss(f), ece: expectedCalibrationError(b), bins: b };
    }),
  };
}
