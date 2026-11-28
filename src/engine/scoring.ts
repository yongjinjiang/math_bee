// Scoring: reasoning is worth more than the final answer.
//   plan 40% · execution 45% · final answer 10% · verification 5%
// Weights are renormalised when a problem has no verification stage.
import type { ErrorKind } from './types';

export const WEIGHTS = { plan: 40, execution: 45, final: 10, verify: 5 } as const;

export interface PlanRecord {
  wrongSubmissions: number;
  hintsUsed: number;
  assists: number; // cards placed by guided help
}

export type StepStatus = 'correct' | 'ecf' | 'kept' | 'revealed';

export interface StepRecord {
  stepId: string;
  status: StepStatus;
  wrongAttempts: number;
  formAttempts: number;
  hintsUsed: number;
  isChoice: boolean;
  errorKinds: ErrorKind[];
  weight: number;
}

export interface StageRecord {
  status: 'correct' | 'ecf' | 'wrong' | 'revealed';
  wrongAttempts: number;
  hintsUsed: number;
  isChoice: boolean;
}

export function planCredit(r: PlanRecord): number {
  if (r.wrongSubmissions === 0 && r.hintsUsed === 0 && r.assists === 0) return 1;
  let c = 1 - 0.15 * r.wrongSubmissions - 0.1 * r.hintsUsed - 0.15 * r.assists;
  // Anti-guessing: repeated rearranging until accepted cannot earn near-full credit.
  if (r.wrongSubmissions >= 3) c = Math.min(c, 0.5);
  if (r.assists > 0) c = Math.min(c, 0.6);
  return clamp(c, 0.15, 1);
}

/** Plan quality label. */
export function planMastery(r: PlanRecord): 'independent' | 'first-attempt-with-hints' | 'self-corrected' | 'assisted' {
  if (r.assists > 0) return 'assisted';
  if (r.wrongSubmissions === 0 && r.hintsUsed === 0) return 'independent';
  if (r.wrongSubmissions === 0) return 'first-attempt-with-hints';
  return 'self-corrected';
}

export function stepCredit(r: StepRecord): number {
  if (r.status === 'revealed' || r.status === 'kept') return 0;
  if (r.status === 'ecf') return 0.85 - 0.1 * r.hintsUsed;
  if (r.isChoice) {
    // guessing between options earns little
    const c = r.wrongAttempts === 0 ? 1 : r.wrongAttempts === 1 ? 0.4 : 0;
    return clamp(c - 0.15 * r.hintsUsed, 0, 1);
  }
  return clamp(1 - 0.25 * r.wrongAttempts - 0.15 * r.hintsUsed - 0.05 * r.formAttempts, 0.25, 1);
}

export function stageCredit(r: StageRecord): number {
  if (r.status === 'revealed' || r.status === 'wrong') return 0;
  if (r.status === 'ecf') return 0.75;
  if (r.isChoice) return r.wrongAttempts === 0 ? clamp(1 - 0.2 * r.hintsUsed, 0, 1) : r.wrongAttempts === 1 ? 0.4 : 0;
  return clamp(1 - 0.35 * r.wrongAttempts - 0.2 * r.hintsUsed, 0.2, 1);
}

export interface ScoreBreakdown {
  plan: number; // points earned
  execution: number;
  final: number;
  verify: number;
  max: { plan: number; execution: number; final: number; verify: number };
  total: number; // 0..100
  planCredit: number;
  executionCredit: number;
}

export function computeScore(plan: PlanRecord, steps: StepRecord[], final: StageRecord, verify: StageRecord | null): ScoreBreakdown {
  const pc = planCredit(plan);
  const totalW = steps.reduce((a, s) => a + s.weight, 0) || 1;
  const ec = steps.reduce((a, s) => a + stepCredit(s) * s.weight, 0) / totalW;
  const fc = stageCredit(final);
  const vc = verify ? stageCredit(verify) : 0;
  const base = verify ? 100 : 100 - WEIGHTS.verify;
  const scale = 100 / base;
  const max = {
    plan: WEIGHTS.plan * scale,
    execution: WEIGHTS.execution * scale,
    final: WEIGHTS.final * scale,
    verify: verify ? WEIGHTS.verify : 0,
  };
  const out = {
    plan: pc * max.plan,
    execution: ec * max.execution,
    final: fc * max.final,
    verify: vc * max.verify,
  };
  return { ...out, max, total: Math.round(out.plan + out.execution + out.final + out.verify), planCredit: pc, executionCredit: ec };
}

function clamp(x: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, x));
}
