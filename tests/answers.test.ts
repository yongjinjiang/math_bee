import { describe, expect, it } from 'vitest';
import { checkResponse, matchMistake } from '../src/engine/answers';
import type { ResponseSpec } from '../src/engine/types';

const v = (spec: ResponseSpec, input: any) => checkResponse(spec, input).verdict;

describe('numbers', () => {
  const n: ResponseSpec = { type: 'number', answer: '10/36' };
  it('accepts equivalent forms', () => {
    for (const x of ['10/36', '5/18', '0.2778', '0.28', ' 5 / 18 ']) expect(v(n, x)).toBe('correct');
  });
  it('rejects wrong values and badly rounded decimals', () => {
    expect(v(n, '0.3')).toBe('incorrect');
    expect(v(n, '0.27')).toBe('incorrect');
  });
  it('handles money, units, thousands separators, mixed numbers, percent', () => {
    expect(v({ type: 'number', answer: 1520 }, '$1,520')).toBe('correct');
    expect(v({ type: 'number', answer: 24 }, '24 ft')).toBe('correct');
    expect(v({ type: 'number', answer: 1.5 }, '1 1/2')).toBe('correct');
    expect(v({ type: 'number', answer: 0.25 }, '25%')).toBe('correct');
    expect(v({ type: 'number', answer: 'sqrt(17)' }, '√17')).toBe('correct');
  });
  it('enforces simplest fraction form without counting it as wrong', () => {
    const s: ResponseSpec = { type: 'number', answer: '5/18', form: 'simplestFraction' };
    expect(v(s, '5/18')).toBe('correct');
    expect(v(s, '10/36')).toBe('form');
    expect(v(s, '0.2778')).toBe('form');
  });
  it('flags letters in a numeric answer as invalid, not wrong', () => {
    expect(v({ type: 'number', answer: 4 }, 'x + 1')).toBe('invalid');
  });
  it('diagnoses place-value and sign slips as computation errors', () => {
    expect(checkResponse({ type: 'number', answer: 6 }, '60').kind).toBe('computation');
    expect(checkResponse({ type: 'number', answer: 6 }, '-6').kind).toBe('computation');
  });
  it('supports an expected-value override (error carried forward)', () => {
    expect(checkResponse({ type: 'number', answer: 6 }, '4', 4).verdict).toBe('correct');
  });
});

describe('expressions', () => {
  const e: ResponseSpec = { type: 'expression', answer: '25 * 2^n', vars: ['n'] };
  it('accepts algebraically equivalent expressions', () => {
    for (const x of ['25*2^n', '25(2^n)', '2^n * 25', '50 * 2^(n-1)']) expect(v(e, x)).toBe('correct');
  });
  it('rejects non-equivalent ones', () => {
    expect(v(e, '25*2n')).toBe('incorrect');
    expect(v(e, '25 + 2^n')).toBe('incorrect');
  });
  it('rejects unknown variables as invalid', () => {
    expect(v(e, '25*2^x')).toBe('invalid');
  });
  it('checks prime factorization form', () => {
    const p: ResponseSpec = { type: 'expression', answer: '2^4 * 3', vars: [], form: 'primeFactorization' };
    expect(v(p, '2^4*3')).toBe('correct');
    expect(v(p, '2*2*2*2*3')).toBe('correct');
    expect(v(p, '3 * 2^4')).toBe('correct');
    expect(v(p, '16*3')).toBe('form');
    expect(v(p, '48')).toBe('form');
  });
});

describe('equations and inequalities', () => {
  const eq: ResponseSpec = { type: 'equation', answer: '12a + 8(150 - a) = 1520', vars: ['a'] };
  it('accepts equivalent equations (scaled, rearranged, simplified)', () => {
    for (const x of ['4a = 320', '320 = 4a', 'a = 80', '12a+1200-8a=1520', '3a + 2(150 - a) = 380']) expect(v(eq, x)).toBe('correct');
  });
  it('rejects non-equivalent equations', () => {
    expect(v(eq, '12a + 8*150 - a = 1520')).toBe('incorrect');
  });
  it('requires solved-for form when asked', () => {
    const s: ResponseSpec = { type: 'equation', answer: 's = 150 - a', vars: ['a', 's'], solvedFor: 's' };
    expect(v(s, 's = 150 - a')).toBe('correct');
    expect(v(s, '150 - a = s')).toBe('correct');
    expect(v(s, 'a + s = 150')).toBe('form');
  });
  const ineq: ResponseSpec = { type: 'inequality', answer: '12 + 3.5 r <= 60', vars: ['r'] };
  it('accepts equivalent inequalities in either direction', () => {
    for (const x of ['12 + 3.5r <= 60', '60 >= 12 + 3.5r', '3.5r <= 48', 'r ≤ 48/3.5', '7r <= 96']) expect(v(ineq, x)).toBe('correct');
  });
  it('detects reversed direction and wrong strictness', () => {
    expect(v(ineq, '12 + 3.5r >= 60')).toBe('incorrect');
    expect(v(ineq, '12 + 3.5r < 60')).toBe('incorrect');
    expect(checkResponse(ineq, '12 + 3.5r < 60').kind).toBe('reading');
  });
});

describe('ratios, tuples, sets, choices', () => {
  it('ratios: equivalence, order, simplest form', () => {
    const r: ResponseSpec = { type: 'ratio', answer: [4, 5], simplest: true };
    expect(v(r, '4:5')).toBe('correct');
    expect(v(r, '4 to 5')).toBe('correct');
    expect(v(r, '24:30')).toBe('form');
    expect(checkResponse(r, '5:4').kind).toBe('reading');
  });
  it('tuples compare each entry numerically', () => {
    const t: ResponseSpec = { type: 'tuple', labels: ['AB', 'BC'], answer: ['sqrt(17)', '1/4'] };
    expect(v(t, ['sqrt(17)', '0.25'])).toBe('correct');
    expect(v(t, ['4.12', '1/4'])).toBe('correct');
    expect(v(t, ['4', '1/4'])).toBe('incorrect');
    expect(v(t, ['', '1/4'])).toBe('invalid');
  });
  it('sets ignore order and report missing/extra items', () => {
    const s: ResponseSpec = { type: 'set', answer: [1, 2, 3, 4, 6, 9, 12, 18, 36] };
    expect(v(s, '36, 18, 12, 9, 6, 4, 3, 2, 1')).toBe('correct');
    expect(v(s, '1, 2, 3, 4, 6, 12, 18, 36')).toBe('incorrect');
  });
  it('choices', () => {
    const c: ResponseSpec = { type: 'choice', options: [{ text: 'a' }, { text: 'b', correct: true }] };
    expect(v(c, 1)).toBe('correct');
    expect(v(c, 0)).toBe('incorrect');
  });
  it('matches authored common mistakes', () => {
    const spec: ResponseSpec = { type: 'number', answer: 6 };
    const m = matchMistake(spec, '1.5', [{ answer: 1.5, kind: 'strategy', feedback: 'x' }]);
    expect(m?.kind).toBe('strategy');
  });
});
