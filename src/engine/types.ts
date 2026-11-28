// Core content types for MathPath. Content lives in /content as YAML and is
// parsed into these shapes. Keep this file the single source of truth for the
// content schema (see docs/CONTENT_GUIDE.md).

export type SubjectId = 'number' | 'ratios' | 'algebra' | 'geometry' | 'statistics' | 'logic';

/** Where a mistake comes from — shown to students so they can tell strategy errors from slips. */
export type ErrorKind = 'strategy' | 'formula' | 'algebra' | 'computation' | 'reading' | 'form';

export interface Subject {
  id: SubjectId;
  name: string;
  color: string;
}

export interface Domain {
  code: string; // e.g. "7.RP" or "A-CED"
  name: string;
  subject: SubjectId;
  overview?: string;
  keyIdeas?: string[];
}

export interface Course {
  id: string; // e.g. "grade7", "im1"
  name: string;
  shortName: string;
  gradeBand: string; // display only, e.g. "Grade 7" or "Grade 9+"
  order: number;
  status: 'active' | 'planned';
  description: string;
  domains: Domain[];
}

export interface Taxonomy {
  subjects: Subject[];
  courses: Course[];
}

export interface WorkedExample {
  problem: string;
  solution: string;
}

export interface Skill {
  id: string;
  name: string;
  course: string;
  domain: string;
  standards: string[];
  summary: string;
  explanation: string;
  formulas?: string[];
  whenToUse?: string[];
  examples: WorkedExample[];
  mistakes: string[];
  prerequisites?: string[];
  strategies?: string[];
  diagram?: string;
}

export interface Strategy {
  id: string;
  name: string;
  icon?: string;
  summary: string;
  what: string;
  when: string[];
  why: string;
  examples: WorkedExample[];
  skills?: string[];
}

// ---------- Responses (what a student types/chooses at a step) ----------

export type NumberForm = 'simplestFraction' | 'integer' | 'exact';
export type ExpressionForm = 'expanded' | 'factored' | 'primeFactorization';

export interface ChoiceOption {
  text: string;
  correct?: boolean;
  feedback?: string;
  kind?: ErrorKind;
}

export type ResponseSpec =
  | { type: 'number'; answer: number | string; tol?: number; form?: NumberForm; unit?: string }
  | { type: 'expression'; answer: string; vars?: string[]; form?: ExpressionForm }
  | { type: 'equation'; answer: string; vars?: string[]; solvedFor?: string }
  | { type: 'inequality'; answer: string; vars?: string[] }
  | { type: 'choice'; options: ChoiceOption[] }
  | { type: 'ratio'; answer: [number, number]; simplest?: boolean }
  | { type: 'tuple'; answer: (number | string)[]; labels: string[]; tol?: number }
  | { type: 'set'; answer: (number | string)[] };

export interface Mistake {
  /** A specific wrong answer (same format a student would type). */
  answer: string | number;
  kind: ErrorKind;
  feedback: string;
}

export interface Step {
  id: string;
  /** Short planning-card text: describes the action, never the result. */
  card: string;
  /** The quantity/fact this step establishes (a variable name). */
  gives: string;
  /** Quantities this step relies on (produced by earlier steps). */
  needs?: string[];
  prompt: string;
  response: ResponseSpec;
  /** Expression (in terms of `needs` variables) recomputing this step's answer — enables error-carried-forward. */
  ecf?: string;
  hints?: string[];
  mistakes?: Mistake[];
  explanation: string;
  skill?: string;
  strategy?: string;
  weight?: number;
}

export interface Pathway {
  id: string;
  name: string;
  description?: string;
  steps: string[];
}

export interface Distractor {
  id: string;
  card: string;
  why: string;
}

export interface FinalStage {
  prompt: string;
  response: ResponseSpec;
  /** One expression per pathway style; the first one evaluable from the student's own quantities is used. */
  ecf?: string | string[];
  /** Quantities the final answer relies on (for dependency checks). */
  needs?: string[];
  explanation: string;
  mistakes?: Mistake[];
}

export interface VerifyStage {
  prompt: string;
  response: ResponseSpec;
  explanation: string;
}

export interface Problem {
  id: string;
  title: string;
  course: string;
  subject: SubjectId;
  domain: string;
  standards: string[];
  difficulty: 1 | 2 | 3 | 4 | 5;
  statement: string;
  diagram?: string;
  skills: string[];
  strategies: string[];
  /** Human descriptions for the quantities steps give, used in planning feedback. */
  quantities: Record<string, string>;
  steps: Step[];
  pathways: Pathway[];
  distractors?: Distractor[];
  planHints?: string[];
  final: FinalStage;
  verify?: VerifyStage;
  reflection?: string;
  solution: string;
  /** Extra boolean assertions (mathjs syntax, using quantity names) checked by the validator. */
  checks?: string[];
  source: { type: 'original' | 'adapted'; description: string; url?: string };
  license: string;
  review: { status: 'draft' | 'auto-checked' | 'reviewed'; reviewedBy?: string; date?: string; notes?: string };
}

export interface ContentBundle {
  taxonomy: Taxonomy;
  skills: Skill[];
  strategies: Strategy[];
  problems: Problem[];
  diagrams: Record<string, string>;
}

export type ChallengeMode = 'guided' | 'select' | 'missing' | 'independent';

export const MODE_INFO: Record<ChallengeMode, { name: string; description: string; available: boolean }> = {
  guided: {
    name: 'Guided Thinking',
    description: 'All the reasoning steps are given. Arrange them into a logical plan, then carry it out.',
    available: true,
  },
  select: {
    name: 'Select & Arrange',
    description: 'Some cards are unnecessary or misleading. Choose the steps you need and put them in order.',
    available: true,
  },
  missing: {
    name: 'Missing Steps',
    description: 'Part of the plan is given. Reconstruct the missing reasoning. (Coming later.)',
    available: false,
  },
  independent: {
    name: 'Independent Thinking',
    description: 'Build your own solution path with minimal help. (Coming later.)',
    available: false,
  },
};
