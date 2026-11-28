// A sandboxed mathjs instance plus small numeric helpers.
import { create, all, type MathNode } from 'mathjs';

export const math = create(all, { number: 'number' });
const parse = math.parse.bind(math);

// Recommended hardening: student input must never be able to redefine functions.
const limited = (name: string) => () => {
  throw new Error(`Function ${name} is disabled`);
};
math.import(
  {
    import: limited('import'),
    createUnit: limited('createUnit'),
    evaluate: limited('evaluate'),
    parse: limited('parse'),
    simplify: limited('simplify'),
    derivative: limited('derivative'),
    resolve: limited('resolve'),
  },
  { override: true },
);

export { parse };

const CONSTANTS = new Set(['pi', 'PI', 'e', 'E', 'i', 'Infinity', 'NaN', 'true', 'false', 'tau', 'phi']);

/** Turn typed/pasted math into mathjs syntax. */
export function normalizeMath(raw: string): string {
  let s = raw.trim();
  s = s
    .replace(/[×·∙⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/≤|=</g, '<=')
    .replace(/≥|=>/g, '>=')
    .replace(/π/g, 'pi')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([0-9.]+|[a-zA-Z])/g, 'sqrt($1)')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/\\cdot|\\times/g, '*');
  // percent: 25% -> (25/100)
  s = s.replace(/(\d+(?:\.\d+)?)\s*%/g, '($1/100)');
  return s;
}

/** Strip a leading currency sign, thousands separators and trailing unit words from a numeric answer. */
export function stripNumberDecorations(raw: string): string {
  let s = raw.trim().replace(/^\$\s*/, '').replace(/^-\s*\$\s*/, '-');
  s = s.replace(/(\d),(?=\d{3}\b)/g, '$1');
  // trailing unit words like "cm", "dollars", "square meters", "ft²", "rides"
  const m = s.match(/^(.*?[0-9)])\s*([a-zA-Z][a-zA-Z.\s²³^0-9]*)$/);
  if (m) {
    const tail = m[2].trim();
    if (!/^(pi|sqrt|e)\b/.test(tail)) s = m[1];
  }
  // mixed number: 1 1/2 -> (1+1/2)
  const mixed = s.match(/^(-?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) s = `${mixed[1]}(${mixed[2]}+${mixed[3]}/${mixed[4]})`;
  return s;
}

export function symbolsOf(node: MathNode): string[] {
  const out = new Set<string>();
  node.traverse((n: any, _path: string, parent: any) => {
    if (n.isSymbolNode) {
      const isFnName = parent && parent.isFunctionNode && parent.fn === n;
      if (!isFnName && !CONSTANTS.has(n.name)) out.add(n.name);
    }
  });
  return [...out];
}

/** Evaluate a constant numeric expression (fractions, sqrt, pi…). Returns null if not a finite real number. */
export function evalNumber(input: string | number, scope: Record<string, number> = {}): number | null {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  try {
    const node = parse(normalizeMath(input));
    const free = symbolsOf(node).filter((s) => !(s in scope));
    if (free.length) return null;
    const v = node.evaluate({ ...scope });
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (v && typeof v === 'object' && 're' in v && Math.abs((v as any).im) < 1e-12) return (v as any).re;
    return null;
  } catch {
    return null;
  }
}

export function approxEqual(a: number, b: number, absTol?: number): boolean {
  const tol = absTol ?? 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= tol;
}

export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export function isPrime(n: number): boolean {
  if (!Number.isInteger(n) || n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

/** Deterministic pseudo-random generator so equivalence checks are reproducible. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function toTex(input: string): string | null {
  try {
    return parse(normalizeMath(input)).toTex({ parenthesis: 'keep', implicit: 'hide' });
  } catch {
    return null;
  }
}

/** Format a number for display: integers plainly, otherwise up to 4 decimals. */
export function fmt(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return String(Math.round(n * 10000) / 10000);
}
