import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CourseTag, Difficulty, SubjectTag } from '../components/common';
import { allCourses, content, getCourse, isDraft } from '../content';
import { MODE_INFO, type ChallengeMode } from '../engine/types';
import { bestScore, levelUpList, reviewList, updateProfile, useActiveProfile } from '../state/store';

export default function Challenges() {
  const profile = useActiveProfile();
  const navigate = useNavigate();
  const [course, setCourse] = useState(profile?.preferredCourse ?? 'grade6');
  const [subject, setSubject] = useState('all');
  const [mode, setMode] = useState<'guided' | 'select'>('guided');
  const problems = useMemo(
    () => content.problems.filter((p) => !isDraft(p) && (course === 'all' || p.course === course) && (subject === 'all' || p.subject === subject)).sort((a, b) => a.difficulty - b.difficulty),
    [course, subject],
  );
  const review = reviewList(profile);
  const levelUp = levelUpList(profile);
  const play = (ids: string[], from: string, m = mode) => ids.length && navigate(`/play/${ids[0]}?mode=${m}&from=${from}${ids.length > 1 ? `&queue=${ids.slice(1).join(',')}` : ''}`);

  const mixed = () => {
    // one problem per subject where possible, shuffled
    const pool = content.problems.filter((p) => !isDraft(p) && (course === 'all' || p.course === course));
    const bySubject = new Map<string, string[]>();
    pool.forEach((p) => bySubject.set(p.subject, [...(bySubject.get(p.subject) ?? []), p.id]));
    const pick = [...bySubject.values()].map((ids) => ids[Math.floor(Math.random() * ids.length)]).sort(() => Math.random() - 0.5);
    play(pick.slice(0, 4), 'mixed');
  };

  return (
    <div className="page">
      <h1>Challenges</h1>
      <p className="muted">Choose a level and a mode. Levels are independent of your school grade — work wherever you are learning.</p>

      <div className="filters card">
        <label>
          Level
          <select
            value={course}
            onChange={(e) => {
              setCourse(e.target.value);
              if (profile && e.target.value !== 'all') updateProfile(profile.id, { preferredCourse: e.target.value });
            }}
          >
            {allCourses().map((c) => (
              <option key={c.id} value={c.id} disabled={c.status !== 'active'}>
                {c.name}
                {c.status !== 'active' ? ' (coming later)' : ''}
              </option>
            ))}
            <option value="all">All levels</option>
          </select>
        </label>
        <label>
          Topic
          <select value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="all">All topics</option>
            {content.taxonomy.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="mode-pick">
          <legend>Mode</legend>
          {(Object.keys(MODE_INFO) as ChallengeMode[]).map((m) => (
            <label key={m} className={`mode-opt ${mode === m ? 'on' : ''} ${MODE_INFO[m].available ? '' : 'off'}`} title={MODE_INFO[m].description}>
              <input type="radio" name="mode" disabled={!MODE_INFO[m].available} checked={mode === m} onChange={() => setMode(m as 'guided' | 'select')} />
              {MODE_INFO[m].name}
              {!MODE_INFO[m].available && <span className="small muted"> · later</span>}
            </label>
          ))}
        </fieldset>
        <p className="small muted">{MODE_INFO[mode].description}</p>
      </div>

      <div className="grid three quick">
        <button className="card action-card" onClick={mixed}>
          <span className="big-icon">🎲</span>
          <strong>Mixed challenge</strong>
          <span className="small muted">Up to 4 problems from different topics{course !== 'all' ? ` in ${getCourse(course)?.shortName}` : ''}.</span>
        </button>
        <button className="card action-card" onClick={() => play(review, 'review')} disabled={!review.length}>
          <span className="big-icon">🔁</span>
          <strong>Review mistakes</strong>
          <span className="small muted">{review.length ? `${review.length} problem${review.length === 1 ? '' : 's'} scored below 75.` : 'Nothing to review yet.'}</span>
        </button>
        <button className="card action-card" onClick={() => play(levelUp, 'levelup', 'select')} disabled={!levelUp.length}>
          <span className="big-icon">⬆️</span>
          <strong>Harder mode</strong>
          <span className="small muted">{levelUp.length ? `${levelUp.length} problem${levelUp.length === 1 ? '' : 's'} ready for Select & Arrange.` : 'Finish problems in Guided mode first.'}</span>
        </button>
      </div>

      <h2>Problems ({problems.length})</h2>
      <div className="problem-list">
        {problems.map((p) => {
          const best = bestScore(profile, p.id);
          return (
            <div key={p.id} className="problem-row card">
              <div className="grow">
                <div className="row gap-s wrap">
                  <span className="muted small mono">{p.id}</span>
                  <CourseTag id={p.course} />
                  <SubjectTag id={p.subject} />
                  <Difficulty n={p.difficulty} />
                </div>
                <h3>{p.title}</h3>
              </div>
              {best !== null && <span className={`score-pill ${best >= 75 ? 'good' : 'meh'}`}>Best {best}</span>}
              <Link className="btn primary" to={`/play/${p.id}?mode=${mode}`}>
                Start
              </Link>
            </div>
          );
        })}
        {!problems.length && <p className="muted">No problems match these filters yet.</p>}
      </div>
    </div>
  );
}
