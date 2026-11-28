// Load /content from disk (Node). Used by the validator and the tests.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseContent } from '../src/engine/content';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function loadContentFromDisk(root = join(process.cwd(), 'content')) {
  const yaml: Record<string, string> = {};
  const svg: Record<string, string> = {};
  for (const f of walk(root)) {
    const rel = '/content/' + relative(root, f).replace(/\\/g, '/');
    if (f.endsWith('.yaml') || f.endsWith('.yml')) yaml[rel] = readFileSync(f, 'utf8');
    else if (f.endsWith('.svg')) svg[rel] = readFileSync(f, 'utf8');
  }
  return parseContent(yaml, svg);
}
