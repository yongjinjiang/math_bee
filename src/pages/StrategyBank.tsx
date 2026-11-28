import { Link, useParams } from 'react-router-dom';
import { MasteryBadge, ProblemCard } from '../components/common';
import { MathText } from '../components/MathText';
import { content, getStrategy, problemsForStrategy, skillsForStrategy } from '../content';
import { useActiveProfile } from '../state/store';

export function StrategyList() {
  const profile = useActiveProfile();
  return (
    <div className="page">
      <h1>Strategy Bank</h1>
      <p className="muted">General problem-solving methods. Unlike skills, strategies work across grades and topics — they are how mathematicians get unstuck.</p>
      <div className="grid cards">
        {content.strategies.map((s) => (
          <Link key={s.id} to={`/strategies/${s.id}`} className="card strategy-card">
            <div className="row between">
              <span className="big-icon" aria-hidden>
                {s.icon}
              </span>
              {profile && <MasteryBadge stat={profile.strategies[s.id]} />}
            </div>
            <strong>{s.name}</strong>
            <span className="small muted">{s.summary}</span>
            <span className="small">{problemsForStrategy(s.id).length} problems</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function StrategyDetail() {
  const { id } = useParams();
  const s = id ? getStrategy(id) : undefined;
  if (!s)
    return (
      <div className="page">
        <h1>Strategy not found</h1>
        <Link to="/strategies">Back</Link>
      </div>
    );
  const problems = problemsForStrategy(s.id);
  const skills = skillsForStrategy(s.id);
  return (
    <div className="page narrow">
      <nav className="crumbs small">
        <Link to="/strategies">Strategy Bank</Link>
      </nav>
      <h1>
        <span aria-hidden>{s.icon}</span> {s.name}
      </h1>
      <p className="lead">{s.summary}</p>
      <section>
        <h3>What it means</h3>
        <MathText text={s.what} />
      </section>
      <section>
        <h3>When to use it</h3>
        <ul>
          {s.when.map((w, i) => (
            <li key={i}>
              <MathText text={w} inline />
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>Why it works</h3>
        <MathText text={s.why} />
      </section>
      <section>
        <h3>Examples</h3>
        {s.examples.map((ex, i) => (
          <div className="example" key={i}>
            <MathText text={ex.problem} />
            <details>
              <summary>See it in action</summary>
              <MathText text={ex.solution} />
            </details>
          </div>
        ))}
      </section>
      {skills.length > 0 && (
        <section>
          <h3>Skills where this strategy helps</h3>
          <div className="row wrap gap-s">
            {skills.map((k) => (
              <Link key={k.id} to={`/skills/${k.id}`} className="chip-link">
                📘 {k.name}
              </Link>
            ))}
          </div>
        </section>
      )}
      {problems.length > 0 && (
        <section>
          <h3>Practice with this strategy</h3>
          <div className="grid cards">
            {problems.map((p) => (
              <ProblemCard key={p.id} p={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
