import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useNavigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import Login from './pages/Login';
import Campaigns from './pages/Campaigns';
import Dice from './pages/Dice';
import Workspace from './pages/Workspace';
import type { Section } from './pages/workspace/types';
import './style.css';

const campaignLinks: [Section | 'session', string, string][] = [
  ['overview', '◈', 'Overview'],
  ['characters', '♙', 'Characters'],
  ['session', '✧', 'Live session'],
  ['quests', '⚑', 'Quests'],
  ['npcs', '☺', 'NPCs'],
  ['notes', '▤', 'Notes'],
  ['events', '▦', 'Events'],
];

function Protected({ children }: { children: React.ReactNode }) {
  return useAuth().authenticated ? <>{children}</> : <Navigate to="/login" replace />;
}

function Shell() {
  const { authenticated, logout, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const inCampaign = /^\/campaigns\/[^/]+$/.test(location.pathname);
  const tab = location.hash.slice(1) || 'overview';
  return (
    <div className="ck-shell">
      <aside className="ck-sidebar">
        <Link className="ck-brand" to="/campaigns">
          <span className="ck-brand-icon">⚔</span>
          <span>
            CAMPAIGN
            <br />
            <strong>KEEPER</strong>
          </span>
        </Link>
        <div className="ck-sidebar-label">YOUR ADVENTURE</div>
        <nav className="ck-side-nav">
          {authenticated ? (
            <>
              <NavLink to="/campaigns" end>
                ⌂ <span>My Campaigns</span>
              </NavLink>
              {inCampaign ? (
                campaignLinks.map(([section, icon, label]) => (
                  <Link key={section} to={{ hash: section }} className={tab === section ? 'active' : ''} aria-current={tab === section ? 'page' : undefined}>
                    {icon} &nbsp; {label}
                  </Link>
                ))
              ) : (
                <NavLink to="/dice">
                  ⚄ <span>Dice Roller</span>
                </NavLink>
              )}
            </>
          ) : (
            <Link to="/login">
              ✦ <span>Welcome</span>
            </Link>
          )}
        </nav>
        <div className="ck-sidebar-bottom">
          {authenticated ? (
            <>
              <div className="ck-profile-icon">✦</div>
              <strong>{user?.displayName || 'Adventurer'}</strong>
              <span>Ready for adventure</span>
              <button
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <strong>YOUR STORY AWAITS</strong>
              <span>Every adventure begins somewhere.</span>
            </>
          )}
        </div>
      </aside>
      <div className="ck-content">
        <header className="ck-topbar">
          <div>
            <span className="ck-eyebrow">TABLETOP CAMPAIGN MANAGEMENT</span>
            <div className="ck-top-title">Your next adventure awaits.</div>
          </div>
          <span className="ck-connection">
            <span className="ck-online-dot" /> LOCAL EDITION
          </span>
        </header>
        <main className="ck-main">
          <Routes>
            <Route path="/login" element={authenticated ? <Navigate to="/campaigns" replace /> : <Login />} />
            <Route path="/campaigns" element={<Protected><Campaigns /></Protected>} />
            <Route path="/campaigns/:id" element={<Protected><Workspace /></Protected>} />
            <Route path="/dice" element={<Protected><Dice /></Protected>} />
            <Route path="*" element={<Navigate to={authenticated ? '/campaigns' : '/login'} replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </AuthProvider>
  );
}
