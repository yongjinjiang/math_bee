import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { content, getCourse, getSkill, getSubject, problemsForSkill } from '../content';
import type { ErrorKind, Problem, Skill } from '../engine/types';
import { masteryLevel, MASTERY_LABEL, useActiveProfile, type MasteryStat } from '../state/store';
import { MathText } from './MathText';

export function Diagram({ name, className }: { name?: string; className?: string }) {
  if (!name || !content.diagrams[name]) return null;
  return <figure className={`diagram ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: content.diagrams[name] }} />;
}

export function SubjectTag({ id }: { id: string }) {
  const s = getSubject(id);
  if (!s) return null;
  return (
    <span className="tag" style={{ ['--tag' as any]: s.color }}>
      {s.name}
    </span>
  );
}

export function CourseTag({ id }: { id: string }) {
  return <span className="tag neutral">{getCourse(id)?.shortName ?? id}</span>;
}

export function Difficulty({ n }: { n: number }) {
  return (
    <span className="difficulty" aria-label={`Difficulty ${n} of 5`} title={`Difficulty ${n} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={i <= n ? 'on' : ''} />
      ))}
    </span>
  );
}

export const ERROR_KIND_INFO: Record<ErrorKind, { label: string; tip: string }> = {
  strategy: { label: 'Strategy', tip: 'The approach or the choice of what to calculate needs rethinking.' },
  formula: { label: 'Formula / concept', tip: 'A formula or definition was used incorrectly.' },
  algebra: { label: 'Algebra', tip: 'A transformation of an expression or equation went wrong.' },
  computation: { label: 'Computation slip', tip: 'The method looks right; check the arithmetic.' },
  reading: { label: 'Reading the problem', tip: 'Re-read the question: something in the conditions was missed.' },
  form: { label: 'Answer form', tip: 'The value is right but needs to be written in the requested form.' },
};

export function ErrorKindTag({ kind }: { kind?: ErrorKind }) {
  if (!kind) return null;
  return (
    <span className={`kind kind-${kind}`} title={ERROR_KIND_INFO[kind].tip}>
      {ERROR_KIND_INFO[kind].label}
    </span>
  );
}

export function MasteryBadge({ stat }: { stat?: MasteryStat }) {
  const l = masteryLevel(stat);
  return <span className={`mastery m-${l}`}>{MASTERY_LABEL[l]}</span>;
}

export function MasteryBar({ stat }: { stat?: MasteryStat }) {
  const pct = stat ? Math.round(stat.ewma * 100) : 0;
  return (
    <div className="bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Mastery">
      <div className={`bar-fill m-${masteryLevel(stat)}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function ProblemCard({ p, to }: { p: Problem; to?: string }) {
  const profile = useActiveProfile();
  const attempts = profile?.attempts.filter((a) => a.problemId === p.id) ?? [];
  const best = attempts.length ? Math.max(...attempts.map((a) => a.score)) : null;
  return (
    <Link to={to ?? `/problems/${p.id}`} className="card problem-card">
      <div className="row between">
        <span className="muted small mono">{p.id}</span>
        {best !== null && <span className={`score-pill ${best >= 75 ? 'good' : 'meh'}`}>Best {best}</span>}
      </div>
      <h3>{p.title}</h3>
      <div className="row wrap gap-s">
        <CourseTag id={p.course} />
        <SubjectTag id={p.subject} />
        <Difficulty n={p.difficulty} />
      </div>
    </Link>
  );
}

// ---------------- Skill drawer (open a skill without leaving a challenge) ----------------

const DrawerCtx = createContext<(id: string | null) => void>(() => {});
export const useSkillDrawer = () => useContext(DrawerCtx);

export function SkillDrawerProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string | null>(null);
  const skill = id ? getSkill(id) : undefined;
  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setId(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id]);
  return (
    <DrawerCtx.Provider value={setId}>
      {children}
      {skill && (
        <div className="drawer-backdrop" onClick={() => setId(null)}>
          <aside className="drawer" role="dialog" aria-modal="true" aria-label={skill.name} onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <span className="muted small">Skill Bank</span>
              <button className="btn ghost" onClick={() => setId(null)} aria-label="Close">
                ✕
              </button>
            </div>
            <SkillBody skill={skill} compact />
            <Link className="btn secondary" to={`/skills/${skill.id}`} onClick={() => setId(null)} target="_blank">
              Open full page ↗
            </Link>
          </aside>
        </div>
      )}
    </DrawerCtx.Provider>
  );
}

export function SkillLink({ id }: { id: string }) {
  const open = useSkillDrawer();
  const s = getSkill(id);
  if (!s) return null;
  return (
    <button type="button" className="chip-link" onClick={() => open(id)}>
      📘 {s.name}
    </button>
  );
}

export function SkillBody({ skill, compact = false }: { skill: Skill; compact?: boolean }) {
  return (
    <div className="skill-body">
      {compact ? <h2>{skill.name}</h2> : <h1>{skill.name}</h1>}
      <p className="lead">
        <MathText text={skill.summary} inline />
      </p>
      <MathText text={skill.explanation} />
      <Diagram name={skill.diagram} className="small-diagram" />
      {skill.formulas?.length ? (
        <section>
          <h3>Key formulas & facts</h3>
          <ul className="formula-list">
            {skill.formulas.map((f, i) => (
              <li key={i}>
                <MathText text={f} inline />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {skill.whenToUse?.length ? (
        <section>
          <h3>When to use it</h3>
          <ul>
            {skill.whenToUse.map((f, i) => (
              <li key={i}>
                <MathText text={f} inline />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section>
        <h3>Worked example{skill.examples.length > 1 ? 's' : ''}</h3>
        {skill.examples.map((ex, i) => (
          <div className="example" key={i}>
            <MathText text={ex.problem} />
            <details open={!compact}>
              <summary>Solution</summary>
              <MathText text={ex.solution} />
            </details>
          </div>
        ))}
      </section>
      <section>
        <h3>Common mistakes</h3>
        <ul className="mistakes">
          {skill.mistakes.map((m, i) => (
            <li key={i}>
              <MathText text={m} inline />
            </li>
          ))}
        </ul>
      </section>
      {!compact && <RelatedProblems skillId={skill.id} />}
    </div>
  );
}

function RelatedProblems({ skillId }: { skillId: string }) {
  const ps = problemsForSkill(skillId);
  if (!ps.length) return null;
  return (
    <section>
      <h3>Practice problems</h3>
      <div className="grid cards">
        {ps.map((p) => (
          <ProblemCard key={p.id} p={p} />
        ))}
      </div>
    </section>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children}
    </div>
  );
}
