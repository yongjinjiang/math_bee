// Loads the content bank at build time (Vite glob) and merges local draft problems
// that the project owner imported on the Content Review page.
import { load } from 'js-yaml';
import { parseContent } from '../engine/content';
import type { ContentBundle, Problem } from '../engine/types';

const yamlFiles = import.meta.glob('/content/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const svgFiles = import.meta.glob('/content/diagrams/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const base = parseContent(yamlFiles, svgFiles);

const DRAFT_KEY = 'mathpath.drafts.v1';

export function loadDrafts(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}');
  } catch {
    return {};
  }
}

export function saveDraft(id: string, yaml: string | null) {
  const d = loadDrafts();
  if (yaml === null) delete d[id];
  else d[id] = yaml;
  localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
}

export function parseDraft(yaml: string): Problem {
  const data = load(yaml) as Problem;
  if (!data || typeof data !== 'object' || !data.id) throw new Error('The YAML must describe one problem with an id.');
  return data;
}

function buildBundle(): ContentBundle {
  const drafts: Problem[] = [];
  for (const [id, y] of Object.entries(loadDrafts())) {
    try {
      const p = parseDraft(y);
      drafts.push({ ...p, review: { ...(p.review ?? {}), status: 'draft' }, __draft: true } as Problem);
    } catch {
      console.warn('Skipping unreadable draft', id);
    }
  }
  const ids = new Set(drafts.map((d) => d.id));
  return { ...base, problems: [...base.problems.filter((p) => !ids.has(p.id)), ...drafts] };
}

export let content: ContentBundle = buildBundle();
export function reloadContent() {
  content = buildBundle();
}

export const isDraft = (p: Problem) => Boolean((p as any).__draft);

export function getProblem(id: string) {
  return content.problems.find((p) => p.id === id);
}
export function getSkill(id: string) {
  return content.skills.find((s) => s.id === id);
}
export function getStrategy(id: string) {
  return content.strategies.find((s) => s.id === id);
}
export function getCourse(id: string) {
  return content.taxonomy.courses.find((c) => c.id === id);
}
export function getSubject(id: string) {
  return content.taxonomy.subjects.find((s) => s.id === id);
}
export function getDomain(courseId: string, code: string) {
  return getCourse(courseId)?.domains.find((d) => d.code === code);
}
export const activeCourses = () => content.taxonomy.courses.filter((c) => c.status === 'active').sort((a, b) => a.order - b.order);
export const allCourses = () => [...content.taxonomy.courses].sort((a, b) => a.order - b.order);

export function problemsForSkill(skillId: string) {
  return content.problems.filter((p) => p.skills.includes(skillId) || p.steps.some((s) => s.skill === skillId));
}
export function problemsForStrategy(id: string) {
  return content.problems.filter((p) => p.strategies.includes(id) || p.steps.some((s) => s.strategy === id));
}
export function skillsForStrategy(id: string) {
  const st = getStrategy(id);
  const set = new Set(st?.skills ?? []);
  content.skills.forEach((s) => s.strategies?.includes(id) && set.add(s.id));
  return [...set].map(getSkill).filter(Boolean) as NonNullable<ReturnType<typeof getSkill>>[];
}
/** Skills that list `id` as a prerequisite. */
export function skillsBuildingOn(id: string) {
  return content.skills.filter((s) => s.prerequisites?.includes(id));
}
export const sortedProblems = () =>
  [...content.problems].sort((a, b) => (getCourse(a.course)?.order ?? 0) - (getCourse(b.course)?.order ?? 0) || a.difficulty - b.difficulty || a.id.localeCompare(b.id));
