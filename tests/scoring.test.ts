import { describe, expect, it } from 'vitest';
import { computeScore, planCredit, planMastery, type StepRecord } from '../src/engine/scoring';

const step = (o: Partial<StepRecord> = {}): StepRecord => ({ stepId: 's', status: 'correct', wrongAttempts: 0, formAttempts: 0, hintsUsed: 0, isChoice: false, errorKinds: [], weight: 1, ...o });
const perfectPlan = { wrongSubmissions: 0, hintsUsed: 0, assists: 0 };

describe('scoring', () => {
  it('perfect work scores 100', () => {
    const s = computeScore(perfectPlan, [step(), step()], { status: 'correct', wrongAttempts: 0, hintsUsed: 0, isChoice: false }, { status: 'correct', wrongAttempts: 0, hintsUsed: 0, isChoice: false });
    expect(s.total).toBe(100);
  });
  it('good reasoning with a wrong final answer still scores high', () => {
    const s = computeScore(perfectPlan, [step(), step(), step()], { status: 'wrong', wrongAttempts: 2, hintsUsed: 0, isChoice: false }, { status: 'correct', wrongAttempts: 0, hintsUsed: 0, isChoice: false });
    expect(s.total).toBe(90);
  });
  it('renormalises when there is no verification stage', () => {
    const s = computeScore(perfectPlan, [step()], { status: 'correct', wrongAttempts: 0, hintsUsed: 0, isChoice: false }, null);
    expect(s.total).toBe(100);
    expect(s.max.plan).toBeCloseTo(40 / 0.95);
  });
  it('guessing card orders cannot earn full plan credit', () => {
    expect(planCredit({ wrongSubmissions: 4, hintsUsed: 0, assists: 0 })).toBeLessThanOrEqual(0.5);
    expect(planCredit({ wrongSubmissions: 1, hintsUsed: 0, assists: 0 })).toBeLessThan(1);
    expect(planMastery({ wrongSubmissions: 1, hintsUsed: 0, assists: 0 })).toBe('self-corrected');
    expect(planMastery(perfectPlan)).toBe('independent');
    expect(planCredit({ wrongSubmissions: 0, hintsUsed: 0, assists: 3 })).toBeLessThanOrEqual(0.6);
  });
  it('error-carried-forward earns most of the process credit', () => {
    const ecf = computeScore(perfectPlan, [step({ status: 'kept' }), step({ status: 'ecf' })], { status: 'ecf', wrongAttempts: 0, hintsUsed: 0, isChoice: false }, null);
    const none = computeScore(perfectPlan, [step({ status: 'kept' }), step({ status: 'revealed' })], { status: 'wrong', wrongAttempts: 0, hintsUsed: 0, isChoice: false }, null);
    expect(ecf.total).toBeGreaterThan(none.total + 25);
  });
  it('choice steps punish guessing', () => {
    const one = computeScore(perfectPlan, [step({ isChoice: true, wrongAttempts: 2 })], { status: 'correct', wrongAttempts: 0, hintsUsed: 0, isChoice: false }, null);
    expect(one.executionCredit).toBe(0);
  });
});
