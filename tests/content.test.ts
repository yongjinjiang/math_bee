import { describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../scripts/loadContentNode';
import { validateBundle, validateProblem } from '../src/engine/validate';

const bundle = loadContentFromDisk();

describe('content bank', () => {
  it('has no validation errors', () => {
    const { problems, global } = validateBundle(bundle);
    expect(global.filter((g) => g.level === 'error')).toEqual([]);
    for (const p of problems) expect(p.errors, p.id).toEqual([]);
  });
  it('covers every active course and subject', () => {
    const courses = new Set(bundle.problems.map((p) => p.course));
    for (const c of bundle.taxonomy.courses.filter((c) => c.status === 'active')) expect(courses.has(c.id), c.id).toBe(true);
    const subjects = new Set(bundle.problems.map((p) => p.subject));
    for (const s of bundle.taxonomy.subjects) expect(subjects.has(s.id), s.id).toBe(true);
  });
  it('the validator catches broken content', () => {
    const p = structuredClone(bundle.problems.find((x) => x.id === 'G6-G-01')!);
    p.steps.find((s) => s.id === 'a3')!.response = { type: 'number', answer: 19 }; // arithmetic error
    p.skills.push('no-such-skill');
    p.steps.find((s) => s.id === 'a4')!.needs = ['rect_bottom', 'rect_top', 'area']; // cycle
    const r = validateProblem(p, bundle);
    expect(r.errors.some((e) => e.includes('mismatch'))).toBe(true);
    expect(r.errors.some((e) => e.includes('no-such-skill'))).toBe(true);
    expect(r.errors.some((e) => e.includes('cycle') || e.includes('produced twice') || e.includes('rejected'))).toBe(true);
  });
});
