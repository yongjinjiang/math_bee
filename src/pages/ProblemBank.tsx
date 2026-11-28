import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CourseTag, Diagram, Difficulty, ProblemCard, SubjectTag } from '../components/common';
import { MathText } from '../components/MathText';
import { allCourses, content, getProblem, getSkill, getStrategy, isDraft, parseDraft, reloadContent, saveDraft, sortedProblems } from '../content';
import { displayAnswer } from '../engine/answers';
import { allValidOrders } from '../engine/plan';
import { validateBundle, validateProblem } from '../engine/validate';

export function ProblemList() {
  const [q, setQ] = useState('');
  const [course, setCourse] = useState('all');
  const [subject, setSubject] = useState('all');
  const [diff, setDiff] = useState(0);
  const ql = q.trim().toLowerCase();
  const list = sortedProblems().filter(
    (p) =>
      (course === 'all' || p.course === course) &&
      (subject === 'all' || p.subject === subject) &&
      (!diff || p.difficulty === diff) &&
      (!ql || [p.id, p.title, p.statement, ...p.standards, ...p.skills].join(' ').toLowerCase().includes(ql)),
  );
  return (
    <div className="page">
      <div className="row between wrap">
        <h1>Problem Bank</h1>
        <Link to="/review" className="btn secondary">
          Content review & import
        </Link>
      </div>
      <p className="muted">
        Every problem lists its skills, strategies, solution pathways and source. {content.problems.length} problems across {new Set(content.problems.map((p) => p.course)).size} levels.
      </p>
      <div className="filters card">
        <label className="grow">
          Search
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, standard, skill…" />
        </label>
        <label>
          Level
          <select value={course} onChange={(e) => setCourse(e.target.value)}>
            <option value="all">All</option>
            {allCourses()
              .filter((c) => c.status === 'active')
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortName}
                </option>
              ))}
          </select>
        </label>
        <label>
          Topic
          <select value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="all">All</option>
            {content.taxonomy.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Difficulty
          <select value={diff} onChange={(e) => setDiff(+e.target.value)}>
            <option value={0}>Any</option>
            {[1, 2, 3, 4, 5].map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid cards">
        {list.map((p) => (
          <ProblemCard key={p.id} p={p} />
        ))}
      </div>
      {!list.length && <p className="muted">No problems match.</p>}
    </div>
  );
}

export function ProblemDetail() {
  const { id } = useParams();
  const p = id ? getProblem(id) : undefined;
  const [showSol, setShowSol] = useState(false);
  const report = useMemo(() => (p ? validateProblem(p, content) : null), [p]);
  if (!p || !report)
    return (
      <div className="page">
        <h1>Problem not found</h1>
        <Link to="/problems">Back</Link>
      </div>
    );
  return (
    <div className="page narrow">
      <nav className="crumbs small">
        <Link to="/problems">Problem Bank</Link> › <span className="mono">{p.id}</span>
      </nav>
      <h1>{p.title}</h1>
      <div className="row wrap gap-s">
        <CourseTag id={p.course} />
        <SubjectTag id={p.subject} />
        <Difficulty n={p.difficulty} />
        {p.standards.map((s) => (
          <span className="tag neutral mono" key={s}>
            {s}
          </span>
        ))}
        <ReviewBadge status={p.review.status} draft={isDraft(p)} />
      </div>
      <div className="card statement-card">
        <MathText text={p.statement} />
        <Diagram name={p.diagram} />
      </div>
      <div className="row wrap gap-s">
        <Link className="btn primary" to={`/play/${p.id}?mode=guided`}>
          Play · Guided Thinking
        </Link>
        <Link className="btn secondary" to={`/play/${p.id}?mode=select`}>
          Play · Select & Arrange
        </Link>
      </div>
      <div className="grid two">
        <section>
          <h3>Skills</h3>
          <ul>
            {p.skills.map((s) => (
              <li key={s}>
                <Link to={`/skills/${s}`}>{getSkill(s)?.name ?? s}</Link>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3>Strategies</h3>
          <ul>
            {p.strategies.map((s) => (
              <li key={s}>
                <Link to={`/strategies/${s}`}>
                  {getStrategy(s)?.icon} {getStrategy(s)?.name ?? s}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section>
        <button className="btn ghost" onClick={() => setShowSol((v) => !v)} aria-expanded={showSol}>
          {showSol ? 'Hide' : 'Show'} the worked solution and pathways (spoilers)
        </button>
        {showSol && (
          <div className="spoiler">
            <MathText text={p.solution} />
            <ProblemInternals id={p.id} />
          </div>
        )}
      </section>
      <section className="card meta">
        <h3>Source & license</h3>
        <p className="small">
          {p.source.description} {p.source.url && <a href={p.source.url}>{p.source.url}</a>}
        </p>
        <p className="small">License: {p.license}</p>
        <p className="small">
          Review status: <ReviewBadge status={p.review.status} draft={isDraft(p)} /> {p.review.notes}
        </p>
        <p className="small">
          Automated checks: {report.errors.length ? <span className="bad-text">{report.errors.length} error(s)</span> : <span className="good-text">passed</span>}
          {report.warnings.length > 0 && `, ${report.warnings.length} warning(s)`}.
        </p>
      </section>
    </div>
  );
}

export function ReviewBadge({ status, draft }: { status: string; draft?: boolean }) {
  if (draft) return <span className="tag warn-tag">local draft</span>;
  const label = { draft: 'draft', 'auto-checked': 'auto-checked · awaiting teacher review', reviewed: 'teacher reviewed' }[status] ?? status;
  return <span className={`tag ${status === 'reviewed' ? 'good-tag' : 'neutral'}`}>{label}</span>;
}

/** Full authoring view: steps, dependencies, valid orders, answers, hints. */
function ProblemInternals({ id }: { id: string }) {
  const p = getProblem(id)!;
  return (
    <div className="internals">
      {p.pathways.map((pw) => {
        const orders = allValidOrders(p, pw, 200);
        return (
          <div key={pw.id} className="card">
            <h4>
              Pathway {pw.id}: {pw.name}
            </h4>
            {pw.description && <p className="small muted">{pw.description}</p>}
            <ol>
              {pw.steps.map((sid) => {
                const s = p.steps.find((x) => x.id === sid)!;
                return (
                  <li key={sid}>
                    <strong>{s.card}</strong>
                    <div className="small muted">
                      gives <code>{s.gives}</code>
                      {s.needs?.length ? (
                        <>
                          {' '}
                          · needs {s.needs.map((n) => <code key={n}>{n}</code>)}
                        </>
                      ) : null}
                      {s.ecf && (
                        <>
                          {' '}
                          · ECF <code>{s.ecf}</code>
                        </>
                      )}
                    </div>
                    <div className="small">
                      Answer: <MathText text={displayAnswer(s.response)} inline /> <span className="muted">({s.response.type})</span>
                    </div>
                  </li>
                );
              })}
            </ol>
            <p className="small">
              <strong>{orders.length}</strong> valid order{orders.length === 1 ? '' : 's'}
              {orders.length > 1 && orders.length <= 12 && ':'}
            </p>
            {orders.length > 1 && orders.length <= 12 && (
              <ul className="small mono">
                {orders.map((o, i) => (
                  <li key={i}>{o.join(' → ')}</li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      {p.distractors?.length ? (
        <div className="card">
          <h4>Distractor cards (Select & Arrange)</h4>
          <ul>
            {p.distractors.map((d) => (
              <li key={d.id}>
                <strong>{d.card}</strong> — <span className="muted">{d.why}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="card">
        <h4>Final answer & verification</h4>
        <p className="small">
          Final: <MathText text={displayAnswer(p.final.response)} inline />
        </p>
        {p.verify && (
          <p className="small">
            Verify: <MathText text={displayAnswer(p.verify.response)} inline />
          </p>
        )}
      </div>
    </div>
  );
}

const TEMPLATE = `id: G7-XX-99
title: "My new problem"
course: grade7
subject: algebra
domain: "7.EE"
standards: ["7.EE.B.4a"]
difficulty: 2
statement: |
  Five more than twice a number is 23. What is the number?
skills: [two-step-equations]
strategies: [translate-equation]
quantities:
  eq: "an equation for the situation"
  n: "the number"
steps:
  - id: s1
    card: "Write an equation for the situation"
    gives: eq
    prompt: "Let $n$ be the number. Write an equation."
    response: { type: equation, answer: "2n + 5 = 23", vars: [n] }
    hints: ["Twice a number is $2n$."]
    explanation: "$2n + 5 = 23$."
  - id: s2
    card: "Solve the equation"
    gives: n
    needs: [eq]
    prompt: "Solve for $n$."
    response: { type: number, answer: 9 }
    hints: ["Subtract 5 from both sides first."]
    explanation: "$2n = 18$, so $n = 9$."
pathways:
  - { id: A, name: "Equation", steps: [s1, s2] }
final:
  prompt: "What is the number?"
  response: { type: number, answer: 9 }
  ecf: "n"
  explanation: "The number is 9."
solution: |
  $2n + 5 = 23 \\Rightarrow n = 9$.
source: { type: original, description: "Original problem." }
license: "CC BY 4.0"
review: { status: draft }
`;

export function ContentReview() {
  const [, force] = useState(0);
  const [yaml, setYaml] = useState(TEMPLATE);
  const [msg, setMsg] = useState<{ tone: string; text: string } | null>(null);
  const [preview, setPreview] = useState<ReturnType<typeof validateProblem> | null>(null);
  const all = useMemo(() => validateBundle(content), [content.problems.length]); // eslint-disable-line
  const drafts = content.problems.filter(isDraft);

  const check = () => {
    try {
      const p = parseDraft(yaml);
      const r = validateProblem(p, content);
      setPreview(r);
      setMsg(r.errors.length ? { tone: 'bad', text: `${r.errors.length} error(s) — fix them before saving.` } : { tone: 'good', text: 'Passed automated checks.' });
    } catch (e: any) {
      setPreview(null);
      setMsg({ tone: 'bad', text: e.message });
    }
  };
  const save = () => {
    try {
      const p = parseDraft(yaml);
      const r = validateProblem(p, content);
      if (r.errors.length) return setMsg({ tone: 'bad', text: 'Fix the errors first.' });
      saveDraft(p.id, yaml);
      reloadContent();
      force((n) => n + 1);
      setMsg({ tone: 'good', text: `Saved draft ${p.id} in this browser. You can play it now; to publish it, add the YAML file to content/problems/ in the repository.` });
    } catch (e: any) {
      setMsg({ tone: 'bad', text: e.message });
    }
  };
  const remove = (id: string) => {
    saveDraft(id, null);
    reloadContent();
    force((n) => n + 1);
  };
  const totals = all.problems.reduce((a, r) => ({ e: a.e + r.errors.length, w: a.w + r.warnings.length }), { e: 0, w: 0 });
  return (
    <div className="page">
      <nav className="crumbs small">
        <Link to="/problems">Problem Bank</Link> › Content review
      </nav>
      <h1>Content review</h1>
      <p className="muted">
        For the project owner and reviewers. Content lives in YAML files under <code>content/</code> (see <code>docs/CONTENT_GUIDE.md</code>). Every problem is checked automatically: answers are re-checked by the
        same engine students use, intermediate results are recomputed, dependencies are tested for cycles, and every valid order is confirmed to be accepted.
      </p>
      <div className="grid three">
        <div className="card stat">
          <div className="stat-n">{content.problems.length}</div>
          <div className="muted small">problems</div>
        </div>
        <div className="card stat">
          <div className="stat-n">{content.skills.length}</div>
          <div className="muted small">skills</div>
        </div>
        <div className="card stat">
          <div className="stat-n">{content.strategies.length}</div>
          <div className="muted small">strategies</div>
        </div>
      </div>
      <h2>Automated check results</h2>
      <p className="small">
        {totals.e} errors, {totals.w} warnings across all problems. {all.global.length} bank-level messages.
      </p>
      <div className="table-wrap">
        <table className="review-table">
          <thead>
            <tr>
              <th>Problem</th>
              <th>Level</th>
              <th>Status</th>
              <th>Valid orders</th>
              <th>Checks</th>
            </tr>
          </thead>
          <tbody>
            {all.problems.map((r) => {
              const p = getProblem(r.id)!;
              return (
                <tr key={r.id}>
                  <td>
                    <Link to={`/problems/${r.id}`}>{r.id}</Link> <span className="small">{p.title}</span>
                  </td>
                  <td>
                    <CourseTag id={p.course} />
                  </td>
                  <td>
                    <ReviewBadge status={p.review.status} draft={isDraft(p)} />
                  </td>
                  <td className="mono small">
                    {Object.entries(r.validOrders)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(', ')}
                  </td>
                  <td className="small">
                    {r.errors.length ? <span className="bad-text">{r.errors.join('; ')}</span> : <span className="good-text">✓</span>}
                    {r.warnings.length > 0 && <div className="muted">{r.warnings.join('; ')}</div>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {all.global.length > 0 && (
        <ul className="small">
          {all.global.map((g, i) => (
            <li key={i} className={g.level === 'error' ? 'bad-text' : 'muted'}>
              [{g.where}] {g.message}
            </li>
          ))}
        </ul>
      )}

      <h2>Try a new or edited problem</h2>
      <p className="small muted">
        Paste a problem in YAML format, run the checks, and save it as a <strong>local draft</strong> to play-test it in this browser. Drafts are not published — add the file to <code>content/problems/</code> and
        run <code>npm run validate</code> to make it part of the bank.
      </p>
      <textarea className="yaml-editor" value={yaml} onChange={(e) => setYaml(e.target.value)} spellCheck={false} rows={22} aria-label="Problem YAML" />
      <div className="row gap-s wrap actions">
        <button className="btn secondary" onClick={check}>
          Run checks
        </button>
        <button className="btn primary" onClick={save}>
          Save as local draft
        </button>
      </div>
      {msg && <div className={`feedback ${msg.tone}`}>{msg.text}</div>}
      {preview && (preview.errors.length > 0 || preview.warnings.length > 0) && (
        <ul className="small">
          {preview.errors.map((e, i) => (
            <li key={'e' + i} className="bad-text">
              ✗ {e}
            </li>
          ))}
          {preview.warnings.map((w, i) => (
            <li key={'w' + i} className="muted">
              ! {w}
            </li>
          ))}
        </ul>
      )}
      {drafts.length > 0 && (
        <>
          <h3>Local drafts</h3>
          <ul>
            {drafts.map((d) => (
              <li key={d.id} className="row gap-s">
                <Link to={`/play/${d.id}`}>
                  {d.id} — {d.title}
                </Link>
                <button className="btn ghost small" onClick={() => remove(d.id)}>
                  Delete draft
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="small muted">Card text check: {content.problems.flatMap((p) => p.steps).filter((s) => /\d+\s*=\s*\d+/.test(s.card)).length} cards appear to reveal a computed result (should be 0).</p>
    </div>
  );
}
