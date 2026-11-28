import { useEffect, useRef, useState } from 'react';
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { SkillDrawerProvider } from './components/common';
import { ProfileForm } from './pages/Home';
import Home from './pages/Home';
import Challenges from './pages/Challenges';
import Play from './pages/Play';
import { SkillBankList, SkillDetail, TopicOverview } from './pages/SkillBank';
import { StrategyDetail, StrategyList } from './pages/StrategyBank';
import { ContentReview, ProblemDetail, ProblemList } from './pages/ProblemBank';
import Progress from './pages/Progress';
import { deleteProfile, levelInfo, switchProfile, updateProfile, useActiveProfile, useStore } from './state/store';

const NAV = [
  { to: '/', label: 'Home', icon: '🏠', end: true },
  { to: '/challenges', label: 'Challenges', icon: '🧩' },
  { to: '/skills', label: 'Skill Bank', icon: '📘' },
  { to: '/strategies', label: 'Strategy Bank', icon: '🧭' },
  { to: '/problems', label: 'Problem Bank', icon: '🗂️' },
  { to: '/progress', label: 'My Progress', icon: '📈' },
];

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => window.scrollTo(0, 0), [pathname]);
  return null;
}

function ProfileMenu() {
  const profile = useActiveProfile();
  const profiles = useStore((s) => s.profiles);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [rename, setRename] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  if (!profile) return null;
  const lvl = levelInfo(profile.xp);
  return (
    <div className="profile-menu" ref={ref}>
      <button className="profile-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true">
        <span className="avatar" style={{ background: profile.color }}>
          {profile.name[0]?.toUpperCase()}
        </span>
        <span className="profile-name">
          {profile.name}
          <span className="small muted">Lv {lvl.level}</span>
        </span>
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu-h small muted">Learners on this device</div>
          {Object.values(profiles).map((p) => (
            <button
              key={p.id}
              role="menuitem"
              className={`menu-item ${p.id === profile.id ? 'on' : ''}`}
              onClick={() => {
                switchProfile(p.id);
                setOpen(false);
              }}
            >
              <span className="avatar small-av" style={{ background: p.color }}>
                {p.name[0]?.toUpperCase()}
              </span>
              {p.name}
            </button>
          ))}
          <hr />
          {adding ? (
            <ProfileForm
              onDone={() => {
                setAdding(false);
                setOpen(false);
              }}
            />
          ) : (
            <button className="menu-item" role="menuitem" onClick={() => setAdding(true)}>
              ＋ Add a learner
            </button>
          )}
          {rename !== null ? (
            <form
              className="row gap-s"
              onSubmit={(e) => {
                e.preventDefault();
                updateProfile(profile.id, { name: rename.trim() || profile.name });
                setRename(null);
              }}
            >
              <input value={rename} onChange={(e) => setRename(e.target.value)} maxLength={24} aria-label="New name" autoFocus />
              <button className="btn small">Save</button>
            </form>
          ) : (
            <button className="menu-item" role="menuitem" onClick={() => setRename(profile.name)}>
              ✎ Rename {profile.name}
            </button>
          )}
          {confirmDel ? (
            <div className="confirm">
              <span className="small">Delete {profile.name} and all their progress?</span>
              <div className="row gap-s">
                <button
                  className="btn danger small"
                  onClick={() => {
                    deleteProfile(profile.id);
                    setConfirmDel(false);
                    setOpen(false);
                  }}
                >
                  Delete
                </button>
                <button className="btn ghost small" onClick={() => setConfirmDel(false)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button className="menu-item danger-text" role="menuitem" onClick={() => setConfirmDel(true)}>
              🗑 Delete this learner
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <ScrollTop />
      <SkillDrawerProvider>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <header className="topbar">
          <NavLink to="/" className="brand" aria-label="MathPath home">
            <img src="./favicon.svg" alt="" width={28} height={28} />
            <span>
              Math<strong>Path</strong>
            </span>
          </NavLink>
          <nav className="mainnav" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'active' : '')}>
                <span className="nav-icon" aria-hidden>
                  {n.icon}
                </span>
                <span className="nav-label">{n.label}</span>
              </NavLink>
            ))}
          </nav>
          <ProfileMenu />
        </header>
        <div id="main" tabIndex={-1}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/challenges" element={<Challenges />} />
            <Route path="/play/:id" element={<Play />} />
            <Route path="/skills" element={<SkillBankList />} />
            <Route path="/skills/topic/:course/:domain" element={<TopicOverview />} />
            <Route path="/skills/:id" element={<SkillDetail />} />
            <Route path="/strategies" element={<StrategyList />} />
            <Route path="/strategies/:id" element={<StrategyDetail />} />
            <Route path="/problems" element={<ProblemList />} />
            <Route path="/problems/:id" element={<ProblemDetail />} />
            <Route path="/review" element={<ContentReview />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="*" element={<div className="page"><h1>Page not found</h1></div>} />
          </Routes>
        </div>
        <footer className="footer small muted">
          MathPath · Think, Plan, Solve · Progress is stored only in this browser · Standards references: California Common Core State Standards for Mathematics
        </footer>
      </SkillDrawerProvider>
    </HashRouter>
  );
}
