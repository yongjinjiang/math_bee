import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CourseTag, MasteryBadge, ProblemCard, SkillBody, SubjectTag } from '../components/common';
import { MathText } from '../components/MathText';
import { allCourses, content, getCourse, getDomain, getSkill, getStrategy, skillsBuildingOn } from '../content';
import { useActiveProfile } from '../state/store';

export function SkillBankList() {
  const profile = useActiveProfile();
  const [q, setQ] = useState('');
  const [course, setCourse] = useState('all');
  const ql = q.trim().toLowerCase();
  const match = (s: (typeof content.skills)[number]) =>
    !ql || [s.name, s.summary, s.explanation, ...s.standards, ...(s.formulas ?? [])].join(' ').toLowerCase().includes(ql);
  const courses = allCourses().filter((c) => course === 'all' || c.id === course);
  return (
    <div className="page">
      <h1>Skill Bank</h1>
      <p className="muted">Mathematical concepts organized by level and topic. Each skill has an explanation, formulas, worked examples and common mistakes.</p>
      <div className="filters card">
        <label className="grow">
          Search
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. ratio, slope, 8.G.B.7, hypotenuse" />
        </label>
        <label>
          Level
          <select value={course} onChange={(e) => setCourse(e.target.value)}>
            <option value="all">All levels</option>
            {allCourses().map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {courses.map((c) => {
        const skills = content.skills.filter((s) => s.course === c.id && match(s));
        if (c.status !== 'active')
          return ql ? null : (
            <section key={c.id} className="course-block planned">
              <h2>
                {c.name} <span className="tag neutral">coming later</span>
              </h2>
              <p className="muted small">{c.description}</p>
            </section>
          );
        if (ql && !skills.length) return null;
        return (
          <section key={c.id} className="course-block">
            <h2>{c.name}</h2>
            <p className="muted small">{c.description}</p>
            {c.domains.map((d) => {
              const ds = skills.filter((s) => s.domain === d.code);
              if (ql && !ds.length) return null;
              return (
                <div key={d.code} className="domain-block">
                  <div className="row between wrap">
                    <h3>
                      <span className="mono muted">{d.code}</span> {d.name}
                    </h3>
                    <Link to={`/skills/topic/${c.id}/${encodeURIComponent(d.code)}`} className="small">
                      Topic overview →
                    </Link>
                  </div>
                  {ds.length ? (
                    <div className="grid cards">
                      {ds.map((s) => (
                        <Link key={s.id} to={`/skills/${s.id}`} className="card skill-card">
                          <div className="row between">
                            <strong>{s.name}</strong>
                            <MasteryBadge stat={profile?.skills[s.id]} />
                          </div>
                          <span className="small muted">
                            <MathText text={s.summary} inline />
                          </span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="small muted">Skills for this topic will be added as the bank grows.</p>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

export function SkillDetail() {
  const { id } = useParams();
  const skill = id ? getSkill(id) : undefined;
  const profile = useActiveProfile();
  if (!skill)
    return (
      <div className="page">
        <h1>Skill not found</h1>
        <Link to="/skills">Back to the Skill Bank</Link>
      </div>
    );
  const domain = getDomain(skill.course, skill.domain);
  const stat = profile?.skills[skill.id];
  const buildsOn = skillsBuildingOn(skill.id);
  return (
    <div className="page narrow">
      <nav className="crumbs small">
        <Link to="/skills">Skill Bank</Link> › <Link to={`/skills/topic/${skill.course}/${encodeURIComponent(skill.domain)}`}>{domain?.name ?? skill.domain}</Link>
      </nav>
      <div className="row wrap gap-s">
        <CourseTag id={skill.course} />
        {domain && <SubjectTag id={domain.subject} />}
        {skill.standards.map((s) => (
          <span key={s} className="tag neutral mono" title="California CCSS Mathematics standard">
            {s}
          </span>
        ))}
        {profile && <MasteryBadge stat={stat} />}
      </div>
      <SkillBody skill={skill} />
      <div className="grid two">
        <section>
          <h3>Prerequisites</h3>
          {skill.prerequisites?.length ? (
            <ul>
              {skill.prerequisites.map((p) => (
                <li key={p}>
                  <Link to={`/skills/${p}`}>{getSkill(p)?.name ?? p}</Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">None in the bank yet.</p>
          )}
          {buildsOn.length > 0 && (
            <>
              <h3>Leads to</h3>
              <ul>
                {buildsOn.map((s) => (
                  <li key={s.id}>
                    <Link to={`/skills/${s.id}`}>{s.name}</Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <section>
          <h3>Related strategies</h3>
          <ul>
            {(skill.strategies ?? []).map((s) => (
              <li key={s}>
                <Link to={`/strategies/${s}`}>
                  {getStrategy(s)?.icon} {getStrategy(s)?.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export function TopicOverview() {
  const { course, domain } = useParams();
  const d = course && domain ? getDomain(course, decodeURIComponent(domain)) : undefined;
  const c = course ? getCourse(course) : undefined;
  const skills = useMemo(() => content.skills.filter((s) => s.course === course && s.domain === d?.code), [course, d]);
  const problems = content.problems.filter((p) => p.course === course && p.domain === d?.code);
  if (!d || !c)
    return (
      <div className="page">
        <h1>Topic not found</h1>
        <Link to="/skills">Back</Link>
      </div>
    );
  return (
    <div className="page narrow">
      <nav className="crumbs small">
        <Link to="/skills">Skill Bank</Link> › {c.name}
      </nav>
      <h1>
        <span className="mono muted">{d.code}</span> {d.name}
      </h1>
      <SubjectTag id={d.subject} />
      {d.overview && <MathText text={d.overview} className="lead-block" />}
      {d.keyIdeas?.length ? (
        <section className="card">
          <h3>Big ideas</h3>
          <ul>
            {d.keyIdeas.map((k, i) => (
              <li key={i}>
                <MathText text={k} inline />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <h2>Skills in this topic</h2>
      {skills.length ? (
        <div className="skill-map">
          {skills.map((s) => (
            <Link to={`/skills/${s.id}`} key={s.id} className="card skill-card">
              <strong>{s.name}</strong>
              <span className="small muted">
                <MathText text={s.summary} inline />
              </span>
              {s.prerequisites?.length ? <span className="small">Builds on: {s.prerequisites.map((p) => getSkill(p)?.name ?? p).join(', ')}</span> : null}
            </Link>
          ))}
        </div>
      ) : (
        <p className="muted">Skills for this topic will be added as the bank grows.</p>
      )}
      {problems.length > 0 && (
        <>
          <h2>Problems</h2>
          <div className="grid cards">
            {problems.map((p) => (
              <ProblemCard key={p.id} p={p} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
