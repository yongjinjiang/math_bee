// Answer checking: recognises mathematically equivalent answers rather than matching strings.
import type { ErrorKind, Mistake, ResponseSpec } from './types';
import { approxEqual, evalNumber, gcd, isPrime, normalizeMath, parse, rng, stripNumberDecorations, symbolsOf, fmt } from './mathcore';

export type StudentInput = string | number | string[];

export interface CheckResult {
  verdict: 'correct' | 'incorrect' | 'form' | 'invalid';
  message: string;
  kind?: ErrorKind;
  /** Numeric value of the student's answer when the response is numeric. */
  value?: number;
}

const ok = (message = 'Correct!', value?: number): CheckResult => ({ verdict: 'correct', message, value });
const no = (message = 'Not quite.', kind?: ErrorKind, value?: number): CheckResult => ({ verdict: 'incorrect', message, kind, value });
const invalid = (message: string): CheckResult => ({ verdict: 'invalid', message });
const form = (message: string, value?: number): CheckResult => ({ verdict: 'form', message, kind: 'form', value });

// ---------------- numbers ----------------

function decimalPlaces(s: string): number | null {
  const m = s.trim().match(/^-?\d*\.(\d+)$/);
  return m ? m[1].length : null;
}

export function parseStudentNumber(raw: string): number | null {
  return evalNumber(stripNumberDecorations(raw));
}

function checkNumber(spec: Extract<ResponseSpec, { type: 'number' }>, raw: string, expectedOverride?: number): CheckResult {
  if (!raw.trim()) return invalid('Enter a number.');
  const cleaned = stripNumberDecorations(raw);
  const v = evalNumber(cleaned);
  if (v === null) {
    try {
      const syms = symbolsOf(parse(normalizeMath(cleaned)));
      if (syms.length) return invalid(`This step needs a number, but your answer contains “${syms.join(', ')}”.`);
    } catch {
      /* fall through */
    }
    return invalid('I could not read that as a number. Try something like 12, 3/4, 0.75 or 2 1/2.');
  }
  const expected = expectedOverride ?? evalNumber(spec.answer);
  if (expected === null) throw new Error(`Bad expected answer ${spec.answer}`);

  let match = approxEqual(v, expected, spec.tol);
  let rounded = false;
  if (!match && spec.form !== 'exact') {
    // accept a correctly rounded decimal (at least 2 places) for non-terminating results
    const dp = decimalPlaces(cleaned);
    if (dp !== null && dp >= 2 && Math.abs(v - expected) <= 0.5 * 10 ** -dp * 1.0001) {
      match = true;
      rounded = true;
    }
  }
  if (match) {
    if (spec.form === 'simplestFraction') {
      const m = cleaned.replace(/\s/g, '').match(/^\(?(-?\d+)\)?(?:\/\(?(-?\d+)\)?)?$/);
      if (!m) return form('That value is right — now write it as a fraction in simplest form (like 5/18).', v);
      if (m[2] !== undefined && (gcd(+m[1], +m[2]) !== 1 || Math.abs(+m[2]) === 1))
        return form('That fraction is equivalent, but it is not in simplest form. Divide the numerator and denominator by their greatest common factor.', v);
    }
    if (spec.form === 'integer' && !/^-?\d+$/.test(cleaned.replace(/\s/g, '')))
      return form('Right value — please write it as a whole number.', v);
    if (spec.form === 'exact' && /\.\d/.test(cleaned) && !Number.isInteger(expected))
      return form('Your decimal is close, but this step needs the exact value (a fraction or a radical such as sqrt(17)).', v);
    return ok(rounded ? 'Correct (rounded).' : 'Correct!', v);
  }
  return no(diagnoseNumber(v, expected), diagnoseKind(v, expected), v);
}

function diagnoseKind(v: number, e: number): ErrorKind | undefined {
  if (e !== 0 && approxEqual(v, -e)) return 'computation';
  if (e !== 0) {
    const r = v / e;
    for (const k of [10, 100, 1000, 0.1, 0.01, 0.001]) if (approxEqual(r, k, 1e-9)) return 'computation';
    if (Math.abs(r - 1) < 0.03) return 'computation';
  }
  return undefined;
}

function diagnoseNumber(v: number, e: number): string {
  if (e !== 0 && approxEqual(v, -e)) return 'The size is right but the sign is not. Check whether the result should be positive or negative.';
  if (e !== 0) {
    const r = v / e;
    for (const k of [10, 100, 1000, 0.1, 0.01, 0.001])
      if (approxEqual(r, k, 1e-9)) return 'The digits look right, but the decimal point (place value) is off.';
    if (Math.abs(r - 1) < 0.03) return 'Very close! Check your arithmetic or rounding.';
  }
  return 'Not quite. Re-read what this step asks for and check your calculation.';
}

// ---------------- expressions / equations ----------------

function sampleScopes(vars: string[], count: number, seed = 7): Record<string, number>[] {
  const r = rng(seed);
  const out: Record<string, number>[] = [];
  for (let i = 0; i < count; i++) {
    const scope: Record<string, number> = {};
    // mix of small integers and non-integers in [-6, 6]
    for (const v of vars) scope[v] = Math.round((r() * 12 - 6) * 1000) / 1000 + (i % 2 ? 0.37 : 0);
    out.push(scope);
  }
  return out;
}

function safeEval(node: any, scope: Record<string, number>): number | null {
  try {
    const v = node.evaluate({ ...scope });
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

function parseExpr(raw: string): any | null {
  try {
    return parse(normalizeMath(raw));
  } catch {
    return null;
  }
}

function unknownSymbols(node: any, allowed: string[]): string[] {
  return symbolsOf(node).filter((s) => !allowed.includes(s));
}

/** Are two expressions equal as functions of `vars`? */
export function expressionsEquivalent(a: any, b: any, vars: string[]): boolean {
  const scopes = sampleScopes(vars, 8);
  let compared = 0;
  for (const sc of scopes) {
    const va = safeEval(a, sc);
    const vb = safeEval(b, sc);
    if (va === null || vb === null) continue;
    compared++;
    if (!approxEqual(va, vb, 1e-7 * Math.max(1, Math.abs(va), Math.abs(vb)))) return false;
  }
  return compared >= 4;
}

/** g is a nonzero constant multiple of f (sign required if `positive`). */
function proportional(f: any, g: any, vars: string[], positive: boolean): boolean {
  const scopes = sampleScopes(vars, 10, 11);
  let ratio: number | null = null;
  let compared = 0;
  for (const sc of scopes) {
    const vf = safeEval(f, sc);
    const vg = safeEval(g, sc);
    if (vf === null || vg === null) continue;
    if (Math.abs(vf) < 1e-9) {
      if (Math.abs(vg) > 1e-7) return false;
      continue;
    }
    const r = vg / vf;
    if (ratio === null) ratio = r;
    else if (!approxEqual(r, ratio, 1e-7 * Math.max(1, Math.abs(r)))) return false;
    compared++;
  }
  if (ratio === null || compared < 4 || Math.abs(ratio) < 1e-12) return false;
  return positive ? ratio > 0 : true;
}

function stripParens(n: any): any {
  while (n && n.isParenthesisNode) n = n.content;
  return n;
}

function checkForm(node: any, f: string): string | null {
  const root = stripParens(node);
  if (f === 'primeFactorization') {
    let okForm = true;
    const visit = (n: any) => {
      n = stripParens(n);
      if (n.isOperatorNode && n.op === '*') return n.args.forEach(visit);
      if (n.isOperatorNode && n.op === '^') {
        const base = stripParens(n.args[0]);
        const exp = stripParens(n.args[1]);
        if (!(base.isConstantNode && isPrime(Number(base.value)) && exp.isConstantNode && Number.isInteger(Number(exp.value)))) okForm = false;
        return;
      }
      if (n.isConstantNode && isPrime(Number(n.value))) return;
      okForm = false;
    };
    visit(root);
    return okForm ? null : 'That has the right value, but write it as a product of prime numbers only (for example 2^3 * 3).';
  }
  if (f === 'factored') {
    const r = root.isOperatorNode && root.fn === 'unaryMinus' ? stripParens(root.args[0]) : root;
    if (r.isOperatorNode && (r.op === '*' || r.op === '^')) return null;
    return 'Equivalent, but this step asks for factored form (a product).';
  }
  if (f === 'expanded') {
    let bad = false;
    node.traverse((n: any) => {
      if (n.isOperatorNode && (n.op === '*' || n.op === '^')) {
        for (const a of n.args) {
          const c = stripParens(a);
          if (c.isOperatorNode && (c.op === '+' || c.op === '-') && c.args.length === 2 && symbolsOf(c).length) bad = true;
        }
      }
    });
    return bad ? 'Equivalent, but this step asks you to expand (remove the parentheses).' : null;
  }
  return null;
}

function checkExpression(spec: Extract<ResponseSpec, { type: 'expression' }>, raw: string): CheckResult {
  if (!raw.trim()) return invalid('Enter an expression.');
  if (/[<>=]/.test(raw)) return invalid('This step needs an expression, not an equation — leave out the “=” sign.');
  const s = parseExpr(raw);
  if (!s) return invalid('I could not read that expression. Check your brackets and operators.');
  const e = parseExpr(spec.answer)!;
  const vars = spec.vars ?? symbolsOf(e);
  const unknown = unknownSymbols(s, vars);
  if (unknown.length) return invalid(`Your expression uses “${unknown.join(', ')}”, which isn't one of the variables here (${vars.join(', ') || 'none'}).`);
  if (!expressionsEquivalent(s, e, vars)) return no('That expression is not equivalent to what this step needs. Try substituting a simple value to test it.');
  if (spec.form) {
    const msg = checkForm(s, spec.form);
    if (msg) return form(msg);
  }
  return ok();
}

const REL = /(<=|>=|<|>|=)/;

function splitRelation(raw: string): { left: string; op: string; right: string } | null {
  const s = normalizeMath(raw);
  const parts = s.split(REL);
  if (parts.length !== 3) return null;
  return { left: parts[0], op: parts[1], right: parts[2] };
}

function checkEquation(spec: Extract<ResponseSpec, { type: 'equation' }>, raw: string): CheckResult {
  if (!raw.trim()) return invalid('Enter an equation.');
  const st = splitRelation(raw);
  if (!st || st.op !== '=') return invalid('Write one equation with a single “=” sign.');
  const ex = splitRelation(spec.answer)!;
  const sl = parseExpr(st.left), sr = parseExpr(st.right);
  if (!sl || !sr) return invalid('I could not read one side of your equation.');
  const el = parseExpr(ex.left)!, er = parseExpr(ex.right)!;
  const vars = spec.vars ?? [...new Set([...symbolsOf(el), ...symbolsOf(er)])];
  const unknown = [...new Set([...unknownSymbols(sl, vars), ...unknownSymbols(sr, vars)])];
  if (unknown.length) return invalid(`Your equation uses “${unknown.join(', ')}”, which isn't a variable in this problem (${vars.join(', ')}).`);
  const f = parse(`(${ex.left}) - (${ex.right})`);
  const g = parse(`(${st.left}) - (${st.right})`);
  if (!proportional(f, g, vars, false)) return no('That equation is not equivalent to the relationship this step needs. Check each quantity and operation.');
  if (spec.solvedFor) {
    const L = stripParens(sl), R = stripParens(sr);
    const isolated = (side: any, other: any) => side.isSymbolNode && side.name === spec.solvedFor && !symbolsOf(other).includes(spec.solvedFor!);
    if (!isolated(L, sr) && !isolated(R, sl)) return form(`Equivalent — now finish by isolating ${spec.solvedFor} on one side (like ${spec.solvedFor} = …).`);
  }
  return ok();
}

function normalizeInequality(left: string, op: string, right: string) {
  // express as  expr (> | >=) 0
  if (op === '>' || op === '>=') return { expr: `(${left}) - (${right})`, strict: op === '>' };
  return { expr: `(${right}) - (${left})`, strict: op === '<' };
}

function checkInequality(spec: Extract<ResponseSpec, { type: 'inequality' }>, raw: string): CheckResult {
  if (!raw.trim()) return invalid('Enter an inequality.');
  const st = splitRelation(raw);
  if (!st || st.op === '=') return invalid('Write an inequality using <, >, <= (≤) or >= (≥).');
  const ex = splitRelation(spec.answer)!;
  const sl = parseExpr(st.left), sr = parseExpr(st.right);
  if (!sl || !sr) return invalid('I could not read one side of your inequality.');
  const vars = spec.vars ?? [...new Set([...symbolsOf(parse(ex.left)), ...symbolsOf(parse(ex.right))])];
  const unknown = [...new Set([...unknownSymbols(sl, vars), ...unknownSymbols(sr, vars)])];
  if (unknown.length) return invalid(`Your inequality uses “${unknown.join(', ')}”, which isn't a variable here (${vars.join(', ')}).`);
  const E = normalizeInequality(ex.left, ex.op, ex.right);
  const S = normalizeInequality(st.left, st.op, st.right);
  const f = parse(E.expr), g = parse(S.expr);
  if (!proportional(f, g, vars, true)) {
    if (proportional(f, g, vars, false)) return no('The quantities are right, but the inequality points the wrong way.', 'algebra');
    return no('That inequality does not describe the same condition. Check each quantity and the direction.');
  }
  if (E.strict !== S.strict)
    return no(E.strict ? 'Close — but should the boundary value itself be allowed? Use < or > instead.' : 'Close — but the boundary value is allowed here. Use ≤ or ≥.', 'reading');
  return ok();
}

function parseRatio(raw: string): [number, number] | null {
  const m = raw.replace(/\s+/g, ' ').trim().match(/^(.+?)\s*(?::|\bto\b)\s*(.+)$/i);
  if (!m) return null;
  const a = evalNumber(m[1]), b = evalNumber(m[2]);
  return a === null || b === null ? null : [a, b];
}

function checkRatio(spec: Extract<ResponseSpec, { type: 'ratio' }>, raw: string): CheckResult {
  const r = parseRatio(raw);
  if (!r) return invalid('Write a ratio like 4:5 or 4 to 5.');
  const [a, b] = r, [x, y] = spec.answer;
  if (!approxEqual(a * y, b * x)) {
    if (approxEqual(a * x, b * y)) return no('Check the order — which quantity comes first in the question?', 'reading');
    return no('That ratio is not equivalent to the correct one.');
  }
  if (spec.simplest && !(Number.isInteger(a) && Number.isInteger(b) && gcd(a, b) === 1))
    return form('That ratio is equivalent — now write it in simplest form using whole numbers.');
  return ok();
}

function checkTuple(spec: Extract<ResponseSpec, { type: 'tuple' }>, raws: string[]): CheckResult {
  if (raws.length !== spec.answer.length || raws.some((r) => !r?.trim())) return invalid('Fill in every box.');
  const wrong: string[] = [];
  for (let i = 0; i < spec.answer.length; i++) {
    const v = parseStudentNumber(raws[i]);
    if (v === null) return invalid(`I could not read the value for “${spec.labels[i]}”.`);
    const e = evalNumber(spec.answer[i])!;
    const dp = decimalPlaces(stripNumberDecorations(raws[i]));
    const rounded = dp !== null && dp >= 2 && Math.abs(v - e) <= 0.5 * 10 ** -dp * 1.0001;
    if (!approxEqual(v, e, spec.tol) && !rounded) wrong.push(spec.labels[i]);
  }
  if (wrong.length) return no(`Check ${wrong.length === 1 ? 'this value' : 'these values'}: ${wrong.join(', ')}.`);
  return ok();
}

function checkSet(spec: Extract<ResponseSpec, { type: 'set' }>, raw: string): CheckResult {
  const items = raw.split(/[,;]|\band\b/).map((s) => s.trim()).filter(Boolean);
  if (!items.length) return invalid('List the values separated by commas.');
  const vals = items.map((s) => parseStudentNumber(s));
  if (vals.some((v) => v === null)) return invalid('One of the items is not a number I can read.');
  const expected = spec.answer.map((a) => evalNumber(a)!);
  const remaining = [...expected];
  const extras: number[] = [];
  for (const v of vals as number[]) {
    const i = remaining.findIndex((e) => approxEqual(e, v));
    if (i >= 0) remaining.splice(i, 1);
    else extras.push(v);
  }
  if (!extras.length && !remaining.length) return ok();
  const parts: string[] = [];
  if (extras.length) parts.push(`${extras.map(fmt).join(', ')} ${extras.length === 1 ? "doesn't" : "don't"} belong`);
  if (remaining.length) parts.push(`${remaining.length} value${remaining.length === 1 ? ' is' : 's are'} missing`);
  return no(`Almost: ${parts.join(' and ')}.`, 'computation');
}

function checkChoice(spec: Extract<ResponseSpec, { type: 'choice' }>, index: number): CheckResult {
  const opt = spec.options[index];
  if (!opt) return invalid('Choose one option.');
  if (opt.correct) return ok(opt.feedback ?? 'Correct!');
  return no(opt.feedback ?? 'That is not the best choice. Think about why.', opt.kind ?? 'strategy');
}

/** Check a student input against a response spec. `expectedOverride` replaces a numeric expected value (used for ECF). */
export function checkResponse(spec: ResponseSpec, input: StudentInput, expectedOverride?: number): CheckResult {
  switch (spec.type) {
    case 'number':
      return checkNumber(spec, String(input ?? ''), expectedOverride);
    case 'expression':
      return checkExpression(spec, String(input ?? ''));
    case 'equation':
      return checkEquation(spec, String(input ?? ''));
    case 'inequality':
      return checkInequality(spec, String(input ?? ''));
    case 'ratio':
      return checkRatio(spec, String(input ?? ''));
    case 'tuple':
      return checkTuple(spec, Array.isArray(input) ? input : []);
    case 'set':
      return checkSet(spec, String(input ?? ''));
    case 'choice':
      return checkChoice(spec, typeof input === 'number' ? input : Number(input));
  }
}

/** If a wrong answer matches an authored common mistake, return its targeted feedback. */
export function matchMistake(spec: ResponseSpec, input: StudentInput, mistakes: Mistake[] = []): Mistake | null {
  if (spec.type === 'choice') return null;
  for (const m of mistakes) {
    const probe = withAnswer(spec, m.answer);
    if (!probe) continue;
    const r = checkResponse(probe, input);
    if (r.verdict === 'correct' || r.verdict === 'form') return m;
  }
  return null;
}

/** A copy of `spec` whose expected answer is replaced (used to test inputs against mistakes). */
export function withAnswer(spec: ResponseSpec, answer: string | number): ResponseSpec | null {
  switch (spec.type) {
    case 'number':
      return { ...spec, answer, form: undefined };
    case 'expression':
      return { ...spec, answer: String(answer), form: undefined };
    case 'equation':
      return { ...spec, answer: String(answer), solvedFor: undefined };
    case 'inequality':
      return { ...spec, answer: String(answer) };
    case 'ratio': {
      const r = parseRatio(String(answer));
      return r ? { ...spec, answer: r, simplest: false } : null;
    }
    case 'tuple': {
      const parts = String(answer).split(',').map((s) => s.trim());
      return parts.length === spec.answer.length ? { ...spec, answer: parts } : null;
    }
    case 'set':
      return { ...spec, answer: String(answer).split(',').map((s) => s.trim()) };
    default:
      return null;
  }
}

/** The numeric value of a correct answer (for number-type steps), used as the "true" value of a quantity. */
export function expectedValue(spec: ResponseSpec): number | null {
  return spec.type === 'number' ? evalNumber(spec.answer) : null;
}

/** A displayable version of the expected answer. */
export function displayAnswer(spec: ResponseSpec): string {
  switch (spec.type) {
    case 'number':
      return String(spec.answer) + (spec.unit ? ` ${spec.unit}` : '');
    case 'expression':
    case 'equation':
    case 'inequality':
      return spec.answer;
    case 'ratio':
      return `${spec.answer[0]} : ${spec.answer[1]}`;
    case 'tuple':
      return spec.labels.map((l, i) => `${l} = ${spec.answer[i]}`).join(';  ');
    case 'set':
      return spec.answer.join(', ');
    case 'choice':
      return spec.options.find((o) => o.correct)?.text ?? '';
  }
}
