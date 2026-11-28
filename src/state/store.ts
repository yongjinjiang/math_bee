// Local learner profiles and progress, persisted in localStorage.
// Several profiles can share one browser (e.g. siblings on a family computer).
import { useSyncExternalStore } from 'react';
import type { ChallengeMode, ErrorKind, Problem } from '../engine/types';

export interface StepResult {
  stepId: string;
  status: string;
  credit: number;
  errorKinds: ErrorKind[];
  skill?: string;
  strategy?: string;
}

export interface AttemptRecord {
  problemId: string;
  mode: ChallengeMode;
  date: string; // ISO
  score: number;
  breakdown: { plan: number; execution: number; final: number; verify: number; max: { plan: number; execution: number; final: number; verify: number } };
  planCredit: number;
  executionCredit: number;
  planMastery: string;
  planWrong: number;
  pathwayId: string;
  steps: StepResult[];
  finalStatus: string;
  verifyStatus?: string;
  xp: number;
  context: string;
}

export interface MasteryStat {
  n: number;
  ewma: number;
  independent: number;
  last: string;
}

export interface Profile {
  id: string;
  name: string;
  color: string;
  createdAt: string;
  preferredCourse: string;
  xp: number;
  attempts: AttemptRecord[];
  skills: Record<string, MasteryStat>;
  strategies: Record<string, MasteryStat>;
  achievements: Record<string, string>;
  daily: string[];
  errorKinds: Partial<Record<ErrorKind, number>>;
}

interface State {
  version: 1;
  activeId: string | null;
  profiles: Record<string, Profile>;
}

const KEY = 'mathpath.progress.v1';

function read(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.version === 1) return s;
  } catch {
    /* ignore */
  }
  return { version: 1, activeId: null, profiles: {} };
}

let state: State = typeof localStorage !== 'undefined' ? read() : { version: 1, activeId: null, profiles: {} };
const listeners = new Set<() => void>();

function commit(next: State) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or unavailable */
  }
  listeners.forEach((l) => l());
}

if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      state = read();
      listeners.forEach((l) => l());
    }
  });

export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(
    (cb) => (listeners.add(cb), () => listeners.delete(cb)),
    () => sel(state),
  );
}

export const useActiveProfile = () => useStore((s) => (s.activeId ? s.profiles[s.activeId] ?? null : null));
export const getActiveProfile = () => (state.activeId ? state.profiles[state.activeId] ?? null : null);

export const PROFILE_COLORS = ['#3b5bdb', '#0ca678', '#e8590c', '#ae3ec9', '#d6336c', '#1098ad', '#f59f00', '#495057'];

export function createProfile(name: string, color: string, preferredCourse: string) {
  const id = Math.random().toString(36).slice(2, 10);
  const p: Profile = {
    id,
    name: name.trim() || 'Learner',
    color,
    createdAt: new Date().toISOString(),
    preferredCourse,
    xp: 0,
    attempts: [],
    skills: {},
    strategies: {},
    achievements: {},
    daily: [],
    errorKinds: {},
  };
  commit({ ...state, activeId: id, profiles: { ...state.profiles, [id]: p } });
  return id;
}

export function switchProfile(id: string) {
  commit({ ...state, activeId: id });
}

export function updateProfile(id: string, patch: Partial<Profile>) {
  const p = state.profiles[id];
  if (!p) return;
  commit({ ...state, profiles: { ...state.profiles, [id]: { ...p, ...patch } } });
}

export function deleteProfile(id: string) {
  const profiles = { ...state.profiles };
  delete profiles[id];
  const activeId = state.activeId === id ? Object.keys(profiles)[0] ?? null : state.activeId;
  commit({ ...state, profiles, activeId });
}

export function allProfiles() {
  return Object.values(state.profiles);
}

export function exportProfile(id: string): string {
  return JSON.stringify({ mathpathProfile: 1, profile: state.profiles[id] }, null, 2);
}

export function importProfile(json: string) {
  const data = JSON.parse(json);
  const p: Profile = data?.profile;
  if (!data?.mathpathProfile || !p?.id || !Array.isArray(p.attempts)) throw new Error('This file is not a MathPath profile export.');
  const id = state.profiles[p.id] ? Math.random().toString(36).slice(2, 10) : p.id;
  commit({ ...state, activeId: id, profiles: { ...state.profiles, [id]: { ...p, id } } });
}

// ---------------- levels & XP ----------------

export const LEVELS = [
  { xp: 0, title: 'Apprentice Thinker' },
  { xp: 150, title: 'Problem Explorer' },
  { xp: 400, title: 'Careful Planner' },
  { xp: 750, title: 'Strategist' },
  { xp: 1200, title: 'Analyst' },
  { xp: 1800, title: 'Logician' },
  { xp: 2600, title: 'Theorist' },
  { xp: 3600, title: 'Mathematician' },
];

export function levelInfo(xp: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
  const cur = LEVELS[i];
  const next = LEVELS[i + 1];
  return {
    level: i + 1,
    title: cur.title,
    into: xp - cur.xp,
    span: next ? next.xp - cur.xp : 1,
    nextTitle: next?.title,
    progress: next ? (xp - cur.xp) / (next.xp - cur.xp) : 1,
  };
}

// ---------------- mastery ----------------

export type MasteryLevel = 'new' | 'learning' | 'developing' | 'proficient' | 'mastered';

export function masteryLevel(m?: MasteryStat): MasteryLevel {
  if (!m || m.n === 0) return 'new';
  if (m.ewma < 0.5) return 'learning';
  if (m.ewma < 0.75) return 'developing';
  if (m.ewma < 0.9 || m.independent < 3) return 'proficient';
  return 'mastered';
}

export const MASTERY_LABEL: Record<MasteryLevel, string> = {
  new: 'Not started',
  learning: 'Learning',
  developing: 'Developing',
  proficient: 'Proficient',
  mastered: 'Mastered',
};

function bump(map: Record<string, MasteryStat>, id: string, credit: number, independent: boolean, date: string) {
  const m = map[id];
  map[id] = m
    ? { n: m.n + 1, ewma: 0.65 * m.ewma + 0.35 * credit, independent: m.independent + (independent ? 1 : 0), last: date }
    : { n: 1, ewma: credit, independent: independent ? 1 : 0, last: date };
}

// ---------------- daily challenge ----------------

export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function dailyProblem(profile: Profile, problems: Problem[]): Problem | null {
  const pool = problems.filter((p) => p.course === profile.preferredCourse && !(p as any).__draft);
  const all = pool.length ? pool : problems;
  if (!all.length) return null;
  const solved = new Set(profile.attempts.filter((a) => a.score >= 75).map((a) => a.problemId));
  const fresh = all.filter((p) => !solved.has(p.id));
  const cands = (fresh.length ? fresh : all).sort((a, b) => a.id.localeCompare(b.id));
  return cands[hash(todayKey() + profile.id) % cands.length];
}

export function dailyStreak(profile: Profile) {
  const days = new Set(profile.daily);
  let streak = 0;
  const d = new Date();
  if (!days.has(todayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(todayKey(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

export function bestDailyStreak(profile: Profile) {
  const days = [...new Set(profile.daily)].sort();
  let best = 0, cur = 0, prev: Date | null = null;
  for (const k of days) {
    const d = new Date(k + 'T12:00:00');
    cur = prev && Math.round((d.getTime() - prev.getTime()) / 86400000) === 1 ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = d;
  }
  return best;
}

// ---------------- problem status helpers ----------------

export function attemptsFor(profile: Profile | null, problemId: string) {
  return profile ? profile.attempts.filter((a) => a.problemId === problemId) : [];
}
export function bestScore(profile: Profile | null, problemId: string) {
  const a = attemptsFor(profile, problemId);
  return a.length ? Math.max(...a.map((x) => x.score)) : null;
}
/** Problems whose most recent attempt scored below 75%. */
export function reviewList(profile: Profile | null): string[] {
  if (!profile) return [];
  const latest = new Map<string, AttemptRecord>();
  for (const a of profile.attempts) latest.set(a.problemId, a);
  return [...latest.values()].filter((a) => a.score < 75).map((a) => a.problemId);
}
/** Problems completed in Guided mode but never in Select & Arrange. */
export function levelUpList(profile: Profile | null): string[] {
  if (!profile) return [];
  const guided = new Set(profile.attempts.filter((a) => a.mode === 'guided' && a.score >= 60).map((a) => a.problemId));
  const select = new Set(profile.attempts.filter((a) => a.mode === 'select').map((a) => a.problemId));
  return [...guided].filter((id) => !select.has(id));
}

// ---------------- achievements ----------------

export interface Achievement {
  id: string;
  name: string;
  icon: string;
  description: string;
  test: (p: Profile) => boolean;
}

const independentPlans = (p: Profile) => p.attempts.filter((a) => a.planMastery === 'independent').length;

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-plan', name: 'First Blueprint', icon: '🗺️', description: 'Complete your first challenge.', test: (p) => p.attempts.length >= 1 },
  { id: 'clean-plan', name: 'Clear Thinker', icon: '💡', description: 'Build a correct plan on the first try, without hints.', test: (p) => independentPlans(p) >= 1 },
  { id: 'five-plans', name: 'Master Planner', icon: '🧭', description: 'Build 5 independent plans.', test: (p) => independentPlans(p) >= 5 },
  { id: 'flawless', name: 'Flawless Reasoning', icon: '💎', description: 'Score 100 on a challenge.', test: (p) => p.attempts.some((a) => a.score >= 100) },
  { id: 'resilient', name: 'Resilient', icon: '🌱', description: 'Earn carried-forward credit: right method after an earlier slip.', test: (p) => p.attempts.some((a) => a.steps.some((s) => s.status === 'ecf') || a.finalStatus === 'ecf') },
  { id: 'two-roads', name: 'Two Roads', icon: '🔀', description: 'Solve one problem by two different methods.', test: (p) => {
      const m = new Map<string, Set<string>>();
      p.attempts.forEach((a) => (m.get(a.problemId) ?? m.set(a.problemId, new Set()).get(a.problemId)!).add(a.pathwayId));
      return [...m.values()].some((s) => s.size >= 2);
    } },
  { id: 'selector', name: 'Sharp Eye', icon: '🎯', description: 'Complete a Select & Arrange challenge.', test: (p) => p.attempts.some((a) => a.mode === 'select') },
  { id: 'checker', name: 'Careful Checker', icon: '✅', description: 'Verify 5 answers correctly.', test: (p) => p.attempts.filter((a) => a.verifyStatus === 'correct').length >= 5 },
  { id: 'comeback', name: 'Comeback', icon: '📈', description: 'Improve on a problem you scored below 75 on.', test: (p) => {
      const seen = new Map<string, number>();
      for (const a of p.attempts) {
        const prev = seen.get(a.problemId);
        if (prev !== undefined && prev < 75 && a.score > prev) return true;
        seen.set(a.problemId, Math.min(prev ?? 101, a.score));
      }
      return false;
    } },
  { id: 'streak3', name: 'Habit Builder', icon: '🔥', description: 'Complete daily challenges 3 days in a row.', test: (p) => bestDailyStreak(p) >= 3 },
  { id: 'ten', name: 'Ten Problems', icon: '🏔️', description: 'Complete 10 different problems.', test: (p) => new Set(p.attempts.map((a) => a.problemId)).size >= 10 },
  { id: 'all-subjects', name: 'All-Rounder', icon: '🌐', description: 'Complete problems in all six subjects.', test: (p) => (p as any).__subjects >= 6 },
  { id: 'mastered', name: 'Skill Mastered', icon: '🏅', description: 'Reach “Mastered” in any skill.', test: (p) => Object.values(p.skills).some((m) => masteryLevel(m) === 'mastered') },
];

// ---------------- recording an attempt ----------------

export interface RecordInput {
  problem: Problem;
  mode: ChallengeMode;
  score: number;
  breakdown: AttemptRecord['breakdown'];
  planCredit: number;
  executionCredit: number;
  planMastery: string;
  planWrong: number;
  pathwayId: string;
  steps: StepResult[];
  finalStatus: string;
  verifyStatus?: string;
  context: string;
  subjectOf: (problemId: string) => string | undefined;
}

export interface RecordOutcome {
  xp: number;
  xpParts: { label: string; xp: number }[];
  newAchievements: Achievement[];
  levelBefore: number;
  levelAfter: number;
}

export function recordAttempt(r: RecordInput): RecordOutcome | null {
  const p = getActiveProfile();
  if (!p) return null;
  const date = new Date().toISOString();
  const repeat = p.attempts.some((a) => a.problemId === r.problem.id && a.mode === r.mode);
  const xpParts: { label: string; xp: number }[] = [];
  const base = Math.round(r.score * (r.mode === 'select' ? 1.25 : 1) * (repeat ? 0.5 : 1));
  xpParts.push({ label: `Reasoning score${r.mode === 'select' ? ' × 1.25 (Select & Arrange)' : ''}${repeat ? ' × ½ (repeat)' : ''}`, xp: base });
  if (r.planMastery === 'independent' && !repeat) xpParts.push({ label: 'Independent plan', xp: 15 });
  if (r.verifyStatus === 'correct') xpParts.push({ label: 'Verified your answer', xp: 10 });
  const isDaily = r.context === 'daily' && !p.daily.includes(todayKey());
  if (isDaily) xpParts.push({ label: 'Daily challenge', xp: 25 });
  const xp = xpParts.reduce((a, b) => a + b.xp, 0);

  const skills = { ...p.skills };
  const strategies = { ...p.strategies };
  const independentPlan = r.planMastery === 'independent';
  // step-level skill & strategy evidence
  for (const s of r.steps) {
    const firstTry = s.status === 'correct' && s.credit >= 0.999;
    if (s.skill) bump(skills, s.skill, s.credit, firstTry, date);
    if (s.strategy) bump(strategies, s.strategy, (s.credit + r.planCredit) / 2, firstTry && independentPlan, date);
  }
  // problem-level tags: skills judged by execution, strategies by planning
  for (const k of r.problem.skills) if (!r.steps.some((s) => s.skill === k)) bump(skills, k, r.executionCredit, r.executionCredit > 0.95, date);
  for (const k of r.problem.strategies) bump(strategies, k, r.planCredit, independentPlan, date);

  const errorKinds = { ...p.errorKinds };
  r.steps.forEach((s) => s.errorKinds.forEach((k) => (errorKinds[k] = (errorKinds[k] ?? 0) + 1)));

  const rec: AttemptRecord = {
    problemId: r.problem.id,
    mode: r.mode,
    date,
    score: r.score,
    breakdown: r.breakdown,
    planCredit: r.planCredit,
    executionCredit: r.executionCredit,
    planMastery: r.planMastery,
    planWrong: r.planWrong,
    pathwayId: r.pathwayId,
    steps: r.steps,
    finalStatus: r.finalStatus,
    verifyStatus: r.verifyStatus,
    xp,
    context: r.context,
  };
  const next: Profile = {
    ...p,
    xp: p.xp + xp,
    attempts: [...p.attempts, rec],
    skills,
    strategies,
    errorKinds,
    daily: isDaily ? [...p.daily, todayKey()] : p.daily,
  };
  const subjects = new Set(next.attempts.map((a) => r.subjectOf(a.problemId)).filter(Boolean));
  (next as any).__subjects = subjects.size;
  const newAchievements = ACHIEVEMENTS.filter((a) => !p.achievements[a.id] && a.test(next));
  delete (next as any).__subjects;
  next.achievements = { ...p.achievements };
  newAchievements.forEach((a) => (next.achievements[a.id] = date));
  const levelBefore = levelInfo(p.xp).level;
  updateProfile(p.id, next);
  return { xp, xpParts, newAchievements, levelBefore, levelAfter: levelInfo(next.xp).level };
}
