import { describe, expect, it } from 'vitest';
import { allValidOrders, checkPlan, dealCards, nextAssist, planFeedback, validPrefix } from '../src/engine/plan';
import { loadContentFromDisk } from '../scripts/loadContentNode';

const bundle = loadContentFromDisk();
const get = (id: string) => bundle.problems.find((p) => p.id === id)!;

describe('plan checking', () => {
  const p = get('G6-G-01');
  it('accepts every topological order, not only the author’s', () => {
    const orders = allValidOrders(p, p.pathways[1]);
    expect(orders.length).toBeGreaterThan(1);
    for (const o of orders) expect(checkPlan(p, o).valid).toBe(true);
    // the author order differs from at least one accepted order
    expect(orders.some((o) => o.join() !== p.pathways[1].steps.join())).toBe(true);
  });
  it('accepts either complete method', () => {
    expect(checkPlan(p, ['a2', 'a1', 'a3', 'a4']).valid).toBe(true);
    expect(checkPlan(p, ['b2', 'a1', 'b3', 'b1', 'b4']).valid).toBe(true);
  });
  it('rejects a step placed before what it needs', () => {
    const r = checkPlan(p, ['a3', 'a1', 'a2', 'a4']);
    expect(r.valid).toBe(false);
    expect(r.issues.some((i) => i.type === 'order' && i.stepId === 'a3')).toBe(true);
  });
  it('flags distractors, missing steps and mixed methods', () => {
    expect(checkPlan(p, ['a1', 'a2', 'a3', 'a4', 'd1']).issues.some((i) => i.type === 'distractor')).toBe(true);
    expect(checkPlan(p, ['a1', 'a2', 'a4']).issues.some((i) => i.type === 'missing')).toBe(true);
    const mixed = checkPlan(p, ['a1', 'a2', 'b3', 'a4']);
    expect(mixed.valid).toBe(false);
  });
  it('feedback gets more specific on later attempts but never lists the full order', () => {
    const r = checkPlan(p, ['a3', 'a1', 'a2', 'a4']);
    const first = planFeedback(p, r, 1).join(' ');
    const later = planFeedback(p, r, 2).join(' ');
    expect(first).not.toContain(p.steps.find((s) => s.id === 'a3')!.card);
    expect(later).toContain('needs');
  });
  it('guided help places one valid card at a time', () => {
    const pw = p.pathways[0];
    let prefix: string[] = [];
    for (let i = 0; i < pw.steps.length; i++) {
      const next = nextAssist(p, pw, prefix)!;
      prefix = [...prefix, next];
      expect(validPrefix(p, pw, prefix)).toEqual(prefix);
    }
    expect(checkPlan(p, prefix).valid).toBe(true);
  });
  it('dealt guided cards are never already solved', () => {
    for (const prob of bundle.problems)
      for (let seed = 1; seed < 6; seed++) {
        const cards = dealCards(prob, 'guided', 0, seed);
        if (allValidOrders(prob, prob.pathways[0]).length < 24) continue;
        expect(checkPlan(prob, cards).valid).toBe(false);
      }
  });
  it('select mode deals every step and distractor', () => {
    const cards = dealCards(p, 'select', 0, 3);
    expect(cards).toContain('d1');
    expect(new Set(cards).size).toBe(cards.length);
  });
});
