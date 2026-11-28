// Planning logic: a plan is valid when its cards form a complete pathway AND every
// step comes after the steps that produce the quantities it needs. Any topological
// order of a pathway's dependency graph is accepted — not only the author's order.
import type { Pathway, Problem, Step } from './types';

export interface PlanIssue {
  type: 'distractor' | 'mixed' | 'missing' | 'extra' | 'order' | 'empty';
  stepId?: string;
  needs?: string;
  providerId?: string;
}

export interface PlanCheck {
  valid: boolean;
  pathwayId?: string;
  issues: PlanIssue[];
  /** Number of cards that are placed before something they depend on. */
  orderViolations: number;
}

export function stepMap(p: Problem): Map<string, Step> {
  return new Map(p.steps.map((s) => [s.id, s]));
}

/** Map quantity -> id of the step that gives it, within a pathway. */
export function providers(p: Problem, pathway: Pathway): Map<string, string> {
  const sm = stepMap(p);
  const m = new Map<string, string>();
  for (const id of pathway.steps) m.set(sm.get(id)!.gives, id);
  return m;
}

/** Check that a particular ordered list is a valid ordering of a pathway. */
export function orderIssues(p: Problem, pathway: Pathway, order: string[]): PlanIssue[] {
  const sm = stepMap(p);
  const prov = providers(p, pathway);
  const pos = new Map(order.map((id, i) => [id, i]));
  const issues: PlanIssue[] = [];
  order.forEach((id, i) => {
    for (const need of sm.get(id)?.needs ?? []) {
      const pid = prov.get(need);
      if (pid !== undefined && (pos.get(pid) ?? Infinity) > i) issues.push({ type: 'order', stepId: id, needs: need, providerId: pid });
    }
  });
  return issues;
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

export function checkPlan(p: Problem, order: string[]): PlanCheck {
  if (!order.length) return { valid: false, issues: [{ type: 'empty' }], orderViolations: 0 };
  const distractorIds = new Set((p.distractors ?? []).map((d) => d.id));
  const issues: PlanIssue[] = [];
  for (const id of order) if (distractorIds.has(id)) issues.push({ type: 'distractor', stepId: id });
  const real = order.filter((id) => !distractorIds.has(id));

  const exact = p.pathways.find((pw) => sameSet(pw.steps, real));
  if (exact) {
    const oi = orderIssues(p, exact, real);
    issues.push(...oi);
    return { valid: issues.length === 0, pathwayId: exact.id, issues, orderViolations: oi.length };
  }

  // Not an exact pathway: figure out the closest one to explain what's wrong.
  const contained = p.pathways.filter((pw) => real.every((id) => pw.steps.includes(id)));
  if (contained.length) {
    // all chosen cards belong to one method, but something is missing
    const pw = contained.sort((a, b) => a.steps.length - b.steps.length)[0];
    for (const id of pw.steps) if (!real.includes(id)) issues.push({ type: 'missing', stepId: id });
    const oi = orderIssues(p, pw, real);
    issues.push(...oi);
    return { valid: false, pathwayId: pw.id, issues, orderViolations: oi.length };
  }
  // cards come from more than one method
  const best = [...p.pathways].sort(
    (a, b) => real.filter((id) => !b.steps.includes(id)).length - real.filter((id) => !a.steps.includes(id)).length,
  )[0];
  const covered = p.pathways.some((pw) => pw.steps.every((id) => real.includes(id)));
  for (const id of real) if (!best.steps.includes(id)) issues.push({ type: covered ? 'extra' : 'mixed', stepId: id });
  return { valid: false, pathwayId: best.id, issues, orderViolations: 0 };
}

/** All valid orderings of a pathway (capped), used for content review and tests. */
export function allValidOrders(p: Problem, pathway: Pathway, cap = 5000): string[][] {
  const sm = stepMap(p);
  const prov = providers(p, pathway);
  const deps = new Map(pathway.steps.map((id) => [id, (sm.get(id)!.needs ?? []).map((n) => prov.get(n)).filter(Boolean) as string[]]));
  const out: string[][] = [];
  const rec = (done: string[], left: string[]) => {
    if (out.length >= cap) return;
    if (!left.length) return void out.push([...done]);
    for (const id of left) {
      if (deps.get(id)!.every((d) => done.includes(d))) rec([...done, id], left.filter((x) => x !== id));
    }
  };
  rec([], pathway.steps);
  return out;
}

/**
 * Guided help: return the next card that should be placed, given the cards the
 * student has already locked in (a valid prefix). Prefers the author's order.
 */
export function nextAssist(p: Problem, pathway: Pathway, lockedPrefix: string[]): string | null {
  const sm = stepMap(p);
  const prov = providers(p, pathway);
  for (const id of pathway.steps) {
    if (lockedPrefix.includes(id)) continue;
    const needs = (sm.get(id)!.needs ?? []).map((n) => prov.get(n)).filter(Boolean) as string[];
    if (needs.every((d) => lockedPrefix.includes(d))) return id;
  }
  return null;
}

/** Longest prefix of `order` that can be extended to a valid ordering of `pathway`. */
export function validPrefix(p: Problem, pathway: Pathway, order: string[]): string[] {
  const sm = stepMap(p);
  const prov = providers(p, pathway);
  const prefix: string[] = [];
  for (const id of order) {
    if (!pathway.steps.includes(id)) break;
    const needs = (sm.get(id)!.needs ?? []).map((n) => prov.get(n)).filter(Boolean) as string[];
    if (!needs.every((d) => prefix.includes(d))) break;
    prefix.push(id);
  }
  return prefix;
}

/** Cards dealt to the student in a given mode. */
export function dealCards(p: Problem, mode: 'guided' | 'select', pathwayIndex: number, seed: number): string[] {
  let ids: string[];
  if (mode === 'guided') {
    ids = [...p.pathways[pathwayIndex % p.pathways.length].steps];
  } else {
    const all = new Set<string>();
    p.pathways.forEach((pw) => pw.steps.forEach((s) => all.add(s)));
    ids = [...all, ...(p.distractors ?? []).map((d) => d.id)];
  }
  return shuffle(ids, seed, (arr) => {
    // never deal an already-valid order in guided mode
    if (mode !== 'guided') return true;
    return checkPlan(p, arr).valid === false || arr.length < 2;
  });
}

function shuffle<T>(arr: T[], seed: number, accept: (a: T[]) => boolean): T[] {
  let s = seed || 1;
  const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let tries = 0; tries < 30; tries++) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    if (accept(a)) return a;
  }
  return [...arr].reverse();
}

/** Card text for any id (step or distractor). */
export function cardText(p: Problem, id: string): string {
  return p.steps.find((s) => s.id === id)?.card ?? p.distractors?.find((d) => d.id === id)?.card ?? id;
}

/** Turn a plan check into student-facing feedback. Feedback grows more specific with attempts. */
export function planFeedback(p: Problem, check: PlanCheck, attempt: number): string[] {
  if (check.valid) return [];
  const msgs: string[] = [];
  const q = (v?: string) => (v ? p.quantities[v] ?? v : 'something');
  const distractors = check.issues.filter((i) => i.type === 'distractor');
  const missing = check.issues.filter((i) => i.type === 'missing');
  const mixed = check.issues.filter((i) => i.type === 'mixed' || i.type === 'extra');
  const order = check.issues.filter((i) => i.type === 'order');

  if (check.issues.some((i) => i.type === 'empty')) return ['Add some cards to your plan first.'];

  if (distractors.length) {
    if (attempt <= 1) msgs.push(`${distractors.length === 1 ? 'One card' : `${distractors.length} cards`} in your plan ${distractors.length === 1 ? "isn't" : "aren't"} needed — or would lead you astray. For each card ask: “Does the question actually need this?”`);
    else
      distractors.forEach((d) => {
        const why = p.distractors?.find((x) => x.id === d.stepId)?.why;
        msgs.push(`“${cardText(p, d.stepId!)}” — ${why ?? 'this step is not needed.'}`);
      });
  }
  if (mixed.length) {
    msgs.push(
      mixed[0].type === 'extra'
        ? 'Your plan contains a complete method plus some cards from another method. Pick one method and remove the extra steps.'
        : 'Your plan mixes cards from two different solution methods. Both methods can work — but choose one and use only its steps.',
    );
  }
  if (missing.length) {
    if (attempt <= 1) msgs.push('Your plan is missing at least one step. Can you get from the given information all the way to the answer using only these cards?');
    else
      missing.forEach((m) => {
        const step = p.steps.find((s) => s.id === m.stepId)!;
        msgs.push(`Something in your plan still needs ${q(step.gives)}, but no card finds it.`);
      });
  }
  if (order.length) {
    if (attempt <= 1)
      msgs.push(
        `${order.length === 1 ? 'One step uses' : `${order.length} steps use`} a result that hasn't been found yet at that point. For each card ask: “What do I need to know before I can do this?”`,
      );
    else {
      const o = order[0];
      msgs.push(`“${cardText(p, o.stepId!)}” needs ${q(o.needs)} — but in your plan that is found later.`);
    }
  }
  return msgs;
}
