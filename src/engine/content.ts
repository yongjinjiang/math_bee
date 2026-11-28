// Parse raw YAML files into a ContentBundle. Works in the browser (via import.meta.glob)
// and in Node (validator script / tests) because it only takes path -> text maps.
import { load } from 'js-yaml';
import type { ContentBundle, Problem, Skill, Strategy, Taxonomy } from './types';

export function parseContent(yamlFiles: Record<string, string>, svgFiles: Record<string, string>): ContentBundle {
  let taxonomy: Taxonomy | null = null;
  const skills: Skill[] = [];
  const strategies: Strategy[] = [];
  const problems: Problem[] = [];
  const entries = Object.entries(yamlFiles).sort(([a], [b]) => a.localeCompare(b));
  for (const [path, text] of entries) {
    let data: any;
    try {
      data = load(text);
    } catch (e: any) {
      throw new Error(`YAML error in ${path}: ${e.message}`);
    }
    const p = path.replace(/\\/g, '/');
    if (p.endsWith('taxonomy.yaml')) taxonomy = data as Taxonomy;
    else if (p.includes('/skills/')) skills.push(...((data?.skills ?? []) as Skill[]));
    else if (p.includes('/strategies/')) strategies.push(...((data?.strategies ?? []) as Strategy[]));
    else if (p.includes('/problems/')) problems.push({ ...(data as Problem), __file: p } as Problem);
  }
  if (!taxonomy) throw new Error('content/taxonomy.yaml is missing');
  const diagrams: Record<string, string> = {};
  for (const [path, text] of Object.entries(svgFiles)) diagrams[path.split('/').pop()!.replace(/\.svg$/, '')] = text;
  return { taxonomy, skills, strategies, problems, diagrams };
}
