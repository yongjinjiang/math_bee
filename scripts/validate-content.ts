// npm run validate — checks every problem, skill and strategy. Exits non-zero on errors.
import { loadContentFromDisk } from './loadContentNode';
import { validateBundle } from '../src/engine/validate';

const bundle = loadContentFromDisk();
const { problems, global } = validateBundle(bundle);
let errors = 0;
let warnings = 0;
for (const m of global) {
  if (m.level === 'error') errors++;
  else warnings++;
  console.log(`${m.level === 'error' ? '✗' : '!'} [${m.where}] ${m.message}`);
}
for (const r of problems) {
  errors += r.errors.length;
  warnings += r.warnings.length;
  const orders = Object.entries(r.validOrders).map(([k, v]) => `${k}:${v}`).join(' ');
  const mark = r.errors.length ? '✗' : '✓';
  console.log(`${mark} ${r.id.padEnd(12)} valid orders ${orders}`);
  r.errors.forEach((e) => console.log(`    ✗ ${e}`));
  r.warnings.forEach((w) => console.log(`    ! ${w}`));
}
console.log(`\n${bundle.problems.length} problems, ${bundle.skills.length} skills, ${bundle.strategies.length} strategies — ${errors} errors, ${warnings} warnings`);
if (errors) process.exit(1);
