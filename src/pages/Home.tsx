import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ProblemCard } from '../components/common';
import { activeCourses, content, getCourse, getProblem } from '../content';
import { PROFILE_COLORS, createProfile, dailyProblem, dailyStreak, levelInfo, levelUpList, reviewList, todayKey, useActiveProfile } from '../state/store';

export function ProfileForm({ onDone }: { onDone?: () => void }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(PROFILE_COLORS[0]);
  const [course, setCourse] = useState(activeCourses()[0]?.id ?? 'grade6');
  return (
    <form
      className="card profile-form"
      onSubmit={(e) => {
        e.preventDefault();
        createProfile(name, color, course);
        onDone?.();
      }}
    >
      <label>
        Your name or nickname
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="e.g. Sam" required />
      </label>
      <fieldset>
        <legend>Color</legend>
        <div className="row gap-s wrap">
          {PROFILE_COLORS.map((c) => (
            <button type="button" key={c} className={`swatch ${c === color ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Color ${c}`} aria-pressed={c === color} />
          ))}
        </div>
      </fieldset>
      <label>
        Starting level <span className="muted small">(choose by what you are learning, not only your grade — you can change it anytime)</span>
        <select value={course} onChange={(e) => setCourse(e.target.value)}>
          {activeCourses().map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <button className="btn primary" type="submit">
        Create profile
      </button>
      <p className="small muted">Progress is saved only in this browser. No account, no data sent anywhere.</p>
    </form>
  );
}

export default function Home() {
  const profile = useActiveProfile();
  if (!profile)
    return (
      <div className="page narrow">
        <section className="hero">
          <h1>
            Think. <span className="accent">Plan.</span> Solve.
          </h1>
          <p className="lead">MathPath trains you to organize your mathematical thinking: plan the solution first, carry it out step by step, then check that it makes sense.</p>
        </section>
        <div className="how">
          <div className="how-item">
            <span className="how-n">1</span>
            <strong>Plan</strong>
            <span className="muted small">Arrange reasoning cards into a logical solution.</span>
          </div>
          <div className="how-item">
            <span className="how-n">2</span>
            <strong>Execute</strong>
            <span className="muted small">Carry out each step — equivalent answers count.</span>
          </div>
          <div className="how-item">
            <span className="how-n">3</span>
            <strong>Check</strong>
            <span className="muted small">Give the answer and verify that it works.</span>
          </div>
        </div>
        <h2>Create your learner profile</h2>
        <ProfileForm />
      </div>
    );
  const lvl = levelInfo(profile.xp);
  const daily = dailyProblem(profile, content.problems);
  const doneToday = profile.daily.includes(todayKey());
  const review = reviewList(profile);
  const levelUp = levelUpList(profile);
  const streak = dailyStreak(profile);
  const course = getCourse(profile.preferredCourse);
  return (
    <div className="page">
      <section className="welcome">
        <div>
          <h1>Welcome back, {profile.name}</h1>
          <p className="muted">
            Level {lvl.level} · <strong>{lvl.title}</strong> · {profile.xp} XP {streak > 0 && <>· 🔥 {streak}-day streak</>}
          </p>
        </div>
        <div className="level-card">
          <div className="small muted">{lvl.nextTitle ? `${lvl.span - lvl.into} XP to ${lvl.nextTitle}` : 'Top level reached'}</div>
          <div className="bar">
            <div className="bar-fill" style={{ width: `${lvl.progress * 100}%` }} />
          </div>
        </div>
      </section>

      <div className="grid two">
        <div className="card daily">
          <div className="row between">
            <h2>Daily challenge</h2>
            <span className="muted small">{course?.shortName}</span>
          </div>
          {daily ? (
            <>
              <h3>{daily.title}</h3>
              <p className="muted small">A fresh problem each day. Bonus XP the first time you finish it today.</p>
              {doneToday ? (
                <p className="feedback good">✓ Done for today — come back tomorrow!</p>
              ) : (
                <Link className="btn primary" to={`/play/${daily.id}?from=daily${profile.attempts.some((a) => a.problemId === daily.id) ? '&mode=select' : ''}`}>
                  Start today’s challenge
                </Link>
              )}
            </>
          ) : (
            <p>No problems available.</p>
          )}
        </div>
        <div className="card">
          <h2>Keep growing</h2>
          <ul className="link-list">
            <li>
              <Link to="/challenges">🧩 Practice a topic or take a mixed challenge</Link>
            </li>
            {review.length > 0 && (
              <li>
                <Link to={`/play/${review[0]}?from=review&queue=${review.slice(1).join(',')}`}>🔁 Review {review.length} problem{review.length === 1 ? '' : 's'} you found hard</Link>
              </li>
            )}
            {levelUp.length > 0 && (
              <li>
                <Link to={`/play/${levelUp[0]}?mode=select&from=levelup&queue=${levelUp.slice(1).join(',')}`}>⬆️ Revisit {levelUp.length} problem{levelUp.length === 1 ? '' : 's'} in Select & Arrange mode</Link>
              </li>
            )}
            <li>
              <Link to="/skills">📘 Study the Skill Bank</Link>
            </li>
            <li>
              <Link to="/strategies">🧭 Explore problem-solving strategies</Link>
            </li>
          </ul>
        </div>
      </div>

      <h2>Recently practiced</h2>
      {profile.attempts.length ? (
        <div className="grid cards">
          {[...new Set([...profile.attempts].reverse().map((a) => a.problemId))]
            .slice(0, 4)
            .map((id) => getProblem(id))
            .filter(Boolean)
            .map((p) => (
              <ProblemCard key={p!.id} p={p!} to={`/play/${p!.id}`} />
            ))}
        </div>
      ) : (
        <p className="muted">
          Nothing yet. Try the daily challenge or <Link to="/challenges">pick a problem</Link>.
        </p>
      )}
      <div className="tip card">
        <strong>Thinking tip:</strong> before calculating anything, ask “What do I know? What do I want? What would I need to know first?”
      </div>
    </div>
  );
}
