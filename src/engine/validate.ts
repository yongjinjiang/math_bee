// Automated content checks. Run by `npm run validate`, by the test suite, and shown
// live on the Content Review page. A problem with errors must not be published.
import { checkResponse, expectedValue, withAnswer } from './answers';
import { evalNumber } from './mathcore';
import { allValidOrders, checkPlan, providers } from './plan';
import type { ContentBundle, Problem, ResponseSpec } from './types';

export interface ValidationMessage {
  level: 'error' | 'warning';
  where: string;
  message: string;
}

export interface ProblemReport {
  id: string;
  errors: string[];
  warnings: string[];
  validOrders: Record<string, number>;
}

/** Feed the authored answer back through the checker — it must be accepted. */
function selfCheck(spec: ResponseSpec): string | null {
  let input: any;
  switch (spec.type) {
    case 'choice': {
      const idx = spec.options.findIndex((o) => o.correct);
      if (idx < 0) return 'choice has no correct option';
      if (spec.options.filter((o) => o.correct).length > 1) return 'choice has more than one correct option';
      input = idx;
      break;
    }
    case 'tuple':
      if (spec.labels.length !== spec.answer.length) return 'tuple labels and answers differ in length';
      input = spec.answer.map(String);
      break;
    case 'ratio':
      input = `${spec.answer[0]}:${spec.answer[1]}`;
      break;
    case 'set':
      input = spec.answer.join(', ');
      break;
    default:
      input = String(spec.answer);
  }
  const r = checkResponse(spec, input);
  return r.verdict === 'correct' ? null : `authored answer is not accepted by the checker (${r.verdict}: ${r.message})`;
}

export function finalEcfList(p: Problem): string[] {
  const e = p.final.ecf;
  return e === undefined ? [] : Array.isArray(e) ? e : [e];
}

export function trueValues(p: Problem): Record<string, number> {
  const vals: Record<string, number> = {};
  for (const s of p.steps) {
    const v = expectedValue(s.response);
    if (v !== null) vals[s.gives] = v;
  }
  return vals;
}

export function validateProblem(p: Problem, bundle: ContentBundle): ProblemReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const validOrders: Record<string, number> = {};
  const req = ['id', 'title', 'course', 'subject', 'domain', 'difficulty', 'statement', 'steps', 'pathways', 'final', 'solution', 'license', 'source', 'review'];
  for (const k of req) if ((p as any)[k] === undefined) errors.push(`missing field “${k}”`);
  if (errors.length) return { id: p.id ?? '?', errors, warnings, validOrders };

  const course = bundle.taxonomy.courses.find((c) => c.id === p.course);
  if (!course) errors.push(`unknown course ${p.course}`);
  else if (!course.domains.some((d) => d.code === p.domain)) errors.push(`domain ${p.domain} is not in course ${p.course}`);
  if (!bundle.taxonomy.subjects.some((s) => s.id === p.subject)) errors.push(`unknown subject ${p.subject}`);
  if (![1, 2, 3, 4, 5].includes(p.difficulty)) errors.push('difficulty must be 1–5');

  const skillIds = new Set(bundle.skills.map((s) => s.id));
  const stratIds = new Set(bundle.strategies.map((s) => s.id));
  for (const s of p.skills ?? []) if (!skillIds.has(s)) errors.push(`skill “${s}” does not exist in the Skill Bank`);
  for (const s of p.strategies ?? []) if (!stratIds.has(s)) errors.push(`strategy “${s}” does not exist in the Strategy Bank`);
  if (p.diagram && !bundle.diagrams[p.diagram]) errors.push(`diagram “${p.diagram}” not found in content/diagrams`);

  const ids = new Set<string>();
  for (const s of p.steps) {
    if (ids.has(s.id)) errors.push(`duplicate step id ${s.id}`);
    ids.add(s.id);
    if (!s.card || !s.prompt || !s.explanation) errors.push(`step ${s.id}: card, prompt and explanation are required`);
    if (s.skill && !skillIds.has(s.skill)) errors.push(`step ${s.id}: skill “${s.skill}” does not exist`);
    if (s.strategy && !stratIds.has(s.strategy)) errors.push(`step ${s.id}: strategy “${s.strategy}” does not exist`);
    if (!p.quantities?.[s.gives]) warnings.push(`step ${s.id}: no description for quantity “${s.gives}” in quantities`);
    const sc = selfCheck(s.response);
    if (sc) errors.push(`step ${s.id}: ${sc}`);
    if (!s.hints?.length && s.response.type !== 'choice') warnings.push(`step ${s.id}: no hints`);
    // hints must not give the answer away outright
    if (s.response.type === 'number') {
      const ans = String(s.response.answer);
      for (const h of s.hints ?? []) if (new RegExp(`(^|[^\\d.])${ans.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\d.]|$)`).test(h)) warnings.push(`step ${s.id}: a hint contains the answer “${ans}”`);
    }
    // mistakes must actually be wrong
    for (const m of s.mistakes ?? []) {
      const probe = withAnswer(s.response, m.answer);
      if (!probe) {
        errors.push(`step ${s.id}: mistake answer “${m.answer}” has the wrong format`);
        continue;
      }
      const asInput = s.response.type === 'tuple' ? String(m.answer).split(',').map((x) => x.trim()) : String(m.answer);
      if (checkResponse(s.response, asInput as any).verdict === 'correct') errors.push(`step ${s.id}: listed mistake “${m.answer}” is accepted as correct`);
    }
  }

  const tv = trueValues(p);
  const allVars = new Set(p.steps.map((s) => s.gives));
  for (const s of p.steps) {
    for (const n of s.needs ?? []) if (!allVars.has(n)) errors.push(`step ${s.id} needs “${n}”, which no step gives`);
    if (s.ecf) {
      if (s.response.type !== 'number') errors.push(`step ${s.id}: ecf is only supported for number responses`);
      const v = evalNumber(s.ecf, tv);
      const e = expectedValue(s.response);
      if (v === null) errors.push(`step ${s.id}: ecf “${s.ecf}” cannot be evaluated from known quantities`);
      else if (e !== null && Math.abs(v - e) > 1e-6 * Math.max(1, Math.abs(e)))
        errors.push(`step ${s.id}: intermediate result mismatch — ecf “${s.ecf}” gives ${v}, but answer is ${e}`);
      const used = (s.ecf.match(/[A-Za-z_]\w*/g) ?? []).filter((w) => allVars.has(w));
      for (const u of used) if (!(s.needs ?? []).includes(u)) errors.push(`step ${s.id}: ecf uses “${u}” but the step does not list it in needs`);
    }
  }

  // pathways
  if (!p.pathways.length) errors.push('at least one pathway is required');
  for (const pw of p.pathways) {
    const before = errors.length;
    const gives = new Map<string, string>();
    for (const sid of pw.steps) {
      const st = p.steps.find((s) => s.id === sid);
      if (!st) {
        errors.push(`pathway ${pw.id}: unknown step ${sid}`);
        continue;
      }
      if (gives.has(st.gives)) errors.push(`pathway ${pw.id}: quantity “${st.gives}” is produced twice`);
      gives.set(st.gives, sid);
    }
    for (const sid of pw.steps) {
      const st = p.steps.find((s) => s.id === sid);
      for (const n of st?.needs ?? []) if (!gives.has(n)) errors.push(`pathway ${pw.id}: step ${sid} needs “${n}” but no step in this pathway gives it`);
    }
    if (errors.length > before) continue;
    const orders = allValidOrders(p, pw);
    validOrders[pw.id] = orders.length;
    if (!orders.length) errors.push(`pathway ${pw.id}: dependency cycle — no valid order exists`);
    if (!checkPlan(p, pw.steps).valid) errors.push(`pathway ${pw.id}: the author's own order is rejected by the plan checker`);
    for (const o of orders.slice(0, 200)) if (!checkPlan(p, o).valid) errors.push(`pathway ${pw.id}: valid order ${o.join('→')} rejected`);
    if (pw.steps.length < 2) warnings.push(`pathway ${pw.id}: fewer than 2 steps — is planning meaningful here?`);
    // every step should contribute to the end (be needed by a later step, or be the last-produced quantity)
    const prov = providers(p, pw);
    const used = new Set<string>();
    pw.steps.forEach((sid) => (p.steps.find((s) => s.id === sid)?.needs ?? []).forEach((n) => used.add(prov.get(n)!)));
    const finalWords = [...finalEcfList(p).join(' ').split(/[^A-Za-z_0-9]+/), ...(p.final.needs ?? [])];
    const finalNeeds = finalWords.filter((w) => prov.has(w)).map((w) => prov.get(w)!);
    finalNeeds.forEach((x) => used.add(x));
    const terminal = pw.steps.filter((sid) => !used.has(sid));
    if (terminal.length > 1) warnings.push(`pathway ${pw.id}: steps ${terminal.join(', ')} are not used by any later step (check dependencies)`);
  }
  // every step should belong to some pathway
  for (const s of p.steps) if (!p.pathways.some((pw) => pw.steps.includes(s.id))) warnings.push(`step ${s.id} is not in any pathway`);
  for (const d of p.distractors ?? []) if (ids.has(d.id)) errors.push(`distractor id ${d.id} collides with a step id`);

  // final + verify
  const fc = selfCheck(p.final.response);
  if (fc) errors.push(`final: ${fc}`);
  for (const expr of finalEcfList(p)) {
    const v = evalNumber(expr, tv);
    const e = expectedValue(p.final.response);
    if (v === null) errors.push(`final: ecf “${expr}” cannot be evaluated`);
    else if (e !== null && Math.abs(v - e) > 1e-6 * Math.max(1, Math.abs(e))) errors.push(`final answer mismatch — ecf “${expr}” gives ${v}, answer is ${e}`);
  }
  for (const n of p.final.needs ?? []) if (!allVars.has(n)) errors.push(`final needs “${n}”, which no step gives`);
  if (p.verify) {
    const vc = selfCheck(p.verify.response);
    if (vc) errors.push(`verify: ${vc}`);
  }
  for (const c of p.checks ?? []) {
    try {
      const v = evalNumber(`(${c}) ? 1 : 0`, tv);
      if (v !== 1) errors.push(`check failed: ${c}`);
    } catch {
      errors.push(`check could not be evaluated: ${c}`);
    }
  }
  if (!p.source?.description) errors.push('source description is required');
  return { id: p.id, errors, warnings, validOrders };
}

export function validateBundle(b: ContentBundle): { problems: ProblemReport[]; global: ValidationMessage[] } {
  const global: ValidationMessage[] = [];
  const seen = new Set<string>();
  for (const p of b.problems) {
    if (seen.has(p.id)) global.push({ level: 'error', where: p.id, message: 'duplicate problem id' });
    seen.add(p.id);
  }
  const skillIds = new Set(b.skills.map((s) => s.id));
  const stratIds = new Set(b.strategies.map((s) => s.id));
  const sk = new Set<string>();
  for (const s of b.skills) {
    if (sk.has(s.id)) global.push({ level: 'error', where: s.id, message: 'duplicate skill id' });
    sk.add(s.id);
    const course = b.taxonomy.courses.find((c) => c.id === s.course);
    if (!course) global.push({ level: 'error', where: s.id, message: `unknown course ${s.course}` });
    else if (!course.domains.some((d) => d.code === s.domain)) global.push({ level: 'error', where: s.id, message: `unknown domain ${s.domain}` });
    for (const pr of s.prerequisites ?? []) if (!skillIds.has(pr)) global.push({ level: 'error', where: s.id, message: `prerequisite “${pr}” does not exist` });
    for (const st of s.strategies ?? []) if (!stratIds.has(st)) global.push({ level: 'error', where: s.id, message: `strategy “${st}” does not exist` });
    if (!s.examples?.length) global.push({ level: 'warning', where: s.id, message: 'no worked example' });
    if (!s.mistakes?.length) global.push({ level: 'warning', where: s.id, message: 'no common mistakes listed' });
  }
  for (const s of b.strategies) for (const k of s.skills ?? []) if (!skillIds.has(k)) global.push({ level: 'error', where: s.id, message: `skill “${k}” does not exist` });
  return { problems: b.problems.map((p) => validateProblem(p, b)), global };
}
