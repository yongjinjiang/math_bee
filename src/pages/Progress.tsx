import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ERROR_KIND_INFO, MasteryBadge, MasteryBar } from '../components/common';
import { activeCourses, content, getProblem } from '../content';
import type { ErrorKind } from '../engine/types';
import { ProfileForm } from './Home';
import { ACHIEVEMENTS, bestDailyStreak, dailyStreak, exportProfile, importProfile, levelInfo, useActiveProfile } from '../state/store';

export default function Progress() {
  const profile = useActiveProfile();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  if (!profile)
    return (
      <div className="page narrow">
        <h1>My Progress</h1>
        <p>Create a profile to start tracking your progress.</p>
        <ProfileForm />
      </div>
    );
  const a = profile.attempts;
  const lvl = levelInfo(profile.xp);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
  const uniq = new Set(a.map((x) => x.problemId)).size;
  const planAcc = avg(a.map((x) => x.planCredit));
  const firstTryPlans = a.filter((x) => x.planWrong === 0).length;
  const independent = a.filter((x) => x.planMastery === 'independent').length;
  const execAcc = avg(a.map((x) => x.executionCredit));
  const kinds = Object.entries(profile.errorKinds).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0)) as [ErrorKind, number][];
  const kindTotal = kinds.reduce((s, [, n]) => s + n, 0);
  const best = a.length ? Math.max(...a.map((x) => x.score)) : 0;
  let run = 0, bestRun = 0;
  for (const x of a) {
    run = x.planMastery === 'independent' ? run + 1 : 0;
    bestRun = Math.max(bestRun, run);
  }
  const download = () => {
    const blob = new Blob([exportProfile(profile.id)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mathpath-${profile.name.replace(/\W+/g, '_')}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="page">
      <h1>My Progress</h1>
      <section className="card level-hero" style={{ ['--pc' as any]: profile.color }}>
        <div className="avatar big" style={{ background: profile.color }}>
          {profile.name[0]?.toUpperCase()}
        </div>
        <div className="grow">
          <h2>
            {profile.name} · Level {lvl.level} {lvl.title}
          </h2>
          <div className="bar">
            <div className="bar-fill" style={{ width: `${lvl.progress * 100}%` }} />
          </div>
          <p className="small muted">
            {profile.xp} XP{lvl.nextTitle ? ` · ${lvl.span - lvl.into} XP to ${lvl.nextTitle}` : ''}
          </p>
        </div>
      </section>

      <div className="grid four">
        <Stat n={uniq} label="problems completed" />
        <Stat n={`${Math.round(planAcc * 100)}%`} label="planning score (avg.)" sub={`${firstTryPlans}/${a.length} plans right first try`} />
        <Stat n={`${Math.round(execAcc * 100)}%`} label="execution score (avg.)" />
        <Stat n={independent} label="independent plans" sub="no hints, first try" />
      </div>

      <div className="grid two">
        <section className="card">
          <h3>Where my mistakes come from</h3>
          {kinds.length ? (
            <ul className="kind-bars">
              {kinds.map(([k, n]) => (
                <li key={k}>
                  <div className="row between small">
                    <span>{ERROR_KIND_INFO[k].label}</span>
                    <span>{n}</span>
                  </div>
                  <div className="bar">
                    <div className={`bar-fill kind-fill-${k}`} style={{ width: `${(n / kindTotal) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">No mistakes recorded yet.</p>
          )}
          <p className="small muted">Strategy and formula mistakes mean “rethink the idea”; computation slips mean “slow down and check”.</p>
        </section>
        <section className="card">
          <h3>Personal records</h3>
          <ul className="records">
            <li>
              <span>Best score</span> <strong>{best}</strong>
            </li>
            <li>
              <span>Independent plans in a row</span> <strong>{bestRun}</strong>
            </li>
            <li>
              <span>Daily streak (current / best)</span>{' '}
              <strong>
                {dailyStreak(profile)} / {bestDailyStreak(profile)}
              </strong>
            </li>
            <li>
              <span>Problems solved by two methods</span> <strong>{countTwoMethods(profile.attempts)}</strong>
            </li>
          </ul>
        </section>
      </div>

      <h2>Achievements</h2>
      <div className="grid achievements">
        {ACHIEVEMENTS.map((ach) => {
          const got = profile.achievements[ach.id];
          return (
            <div key={ach.id} className={`card achievement ${got ? 'got' : 'locked'}`} title={ach.description}>
              <span className="big-icon" aria-hidden>
                {got ? ach.icon : '🔒'}
              </span>
              <strong>{ach.name}</strong>
              <span className="small muted">{ach.description}</span>
            </div>
          );
        })}
      </div>

      <h2>Skill mastery</h2>
      {activeCourses().map((c) => {
        const skills = content.skills.filter((s) => s.course === c.id);
        if (!skills.length) return null;
        return (
          <section key={c.id} className="mastery-block">
            <h3>{c.name}</h3>
            <ul className="mastery-list">
              {skills.map((s) => (
                <li key={s.id}>
                  <Link to={`/skills/${s.id}`}>{s.name}</Link>
                  <MasteryBar stat={profile.skills[s.id]} />
                  <MasteryBadge stat={profile.skills[s.id]} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <h2>Strategy mastery</h2>
      <ul className="mastery-list">
        {content.strategies.map((s) => (
          <li key={s.id}>
            <Link to={`/strategies/${s.id}`}>
              {s.icon} {s.name}
            </Link>
            <MasteryBar stat={profile.strategies[s.id]} />
            <MasteryBadge stat={profile.strategies[s.id]} />
          </li>
        ))}
      </ul>
      <p className="small muted">Mastery is a weighted average of recent evidence. “Mastered” also requires at least three independent successes — not hints or lucky guesses.</p>

      <h2>History</h2>
      {a.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Problem</th>
                <th>Mode</th>
                <th>Plan</th>
                <th>Score</th>
                <th>XP</th>
              </tr>
            </thead>
            <tbody>
              {[...a].reverse().slice(0, 40).map((x, i) => (
                <tr key={i}>
                  <td className="small">{new Date(x.date).toLocaleDateString()}</td>
                  <td>
                    <Link to={`/play/${x.problemId}?mode=${x.mode}`}>{getProblem(x.problemId)?.title ?? x.problemId}</Link>
                  </td>
                  <td className="small">{x.mode === 'select' ? 'Select & Arrange' : 'Guided'}</td>
                  <td className="small">{x.planMastery.replace(/-/g, ' ')}</td>
                  <td>
                    <span className={`score-pill ${x.score >= 75 ? 'good' : 'meh'}`}>{x.score}</span>
                  </td>
                  <td className="small">+{x.xp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">No attempts yet.</p>
      )}

      <h2>Back up or move progress</h2>
      <p className="small muted">Progress lives only in this browser. Export a file to back it up or to move it to another computer.</p>
      <div className="row gap-s wrap">
        <button className="btn secondary" onClick={download}>
          Export my progress
        </button>
        <button className="btn ghost" onClick={() => fileRef.current?.click()}>
          Import a profile file
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              importProfile(await f.text());
              setMsg('Profile imported.');
            } catch (err: any) {
              setMsg(err.message);
            }
          }}
        />
      </div>
      {msg && <p className="feedback info">{msg}</p>}
    </div>
  );
}

function Stat({ n, label, sub }: { n: number | string; label: string; sub?: string }) {
  return (
    <div className="card stat">
      <div className="stat-n">{n}</div>
      <div className="small">{label}</div>
      {sub && <div className="small muted">{sub}</div>}
    </div>
  );
}

function countTwoMethods(attempts: { problemId: string; pathwayId: string }[]) {
  const m = new Map<string, Set<string>>();
  attempts.forEach((a) => {
    if (!m.has(a.problemId)) m.set(a.problemId, new Set());
    m.get(a.problemId)!.add(a.pathwayId);
  });
  return [...m.values()].filter((s) => s.size >= 2).length;
}
