import React, { useMemo } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import logo from '../assets/logo_transparent.png';
import ThemeToggle from './ThemeToggle.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const JLPT_LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'];

function getDaysUntilNextJlpt() {
  const now = new Date();
  const year = now.getFullYear();

  const firstSunday = (y, monthIndex) => {
    const d = new Date(y, monthIndex, 1);
    const offset = (7 - d.getDay()) % 7;
    return new Date(y, monthIndex, 1 + offset);
  };

  const candidates = [
    firstSunday(year, 6), // July
    firstSunday(year, 11), // December
    firstSunday(year + 1, 6),
  ];

  const next = candidates.find((d) => d.getTime() > now.getTime()) || candidates[2];
  const diffDays = Math.max(1, Math.ceil((next.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
  const label = next.getMonth() === 6 ? 'Jul' : 'Dec';
  return { diffDays, label };
}

const navItems = [
  {
    to: '/levels',
    label: 'Levels',
    shortLabel: 'Levels',
    activeBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
    icon: (
      <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498l4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 00-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0z" />
      </svg>
    ),
  },
  {
    to: '/srs-review',
    label: 'SRS Review',
    shortLabel: 'SRS',
    badge: 'FSRS',
    activeBg: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40',
    iconColor: 'text-amber-500 dark:text-amber-400',
    icon: (
      <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
      </svg>
    ),
  },
  {
    to: '/books',
    label: 'Books',
    shortLabel: 'Books',
    activeBg: 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/40',
    iconColor: 'text-sky-600 dark:text-sky-400',
    icon: (
      <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
      </svg>
    ),
  },
  {
    to: '/anki-decks',
    label: 'Anki Decks',
    shortLabel: 'Anki',
    activeBg: 'bg-violet-500/15 text-violet-800 dark:text-violet-300 border-violet-500/40',
    iconColor: 'text-violet-600 dark:text-violet-400',
    icon: (
      <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.429 9.75L2.25 12l4.179 2.25m0-4.5l5.571 3 5.571-3m-11.142 0L2.25 7.5 12 2.25l9.75 5.25-4.179 2.25m0 0L21.75 12l-4.179 2.25m0 0l4.179 2.25L12 21.75 2.25 16.5l4.179-2.25m11.142 0l-5.571 3-5.571-3" />
      </svg>
    ),
  },
  {
    to: '/check-level',
    label: 'Level Check',
    shortLabel: 'Check',
    activeBg: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40',
    iconColor: 'text-rose-500 dark:text-rose-400',
    icon: (
      <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="4.5" />
        <circle cx="12" cy="12" r="1.5" fill="currentColor" />
      </svg>
    ),
  },
];

const MainLayout = () => {
  const { currentUser } = useAuth();
  const location = useLocation();
  const userInitial = (currentUser?.displayName || currentUser?.email || 'U').charAt(0).toUpperCase();
  const jlptCountdown = useMemo(() => getDaysUntilNextJlpt(), []);

  const activeLevel = useMemo(() => {
    const match = location.pathname.match(/\/levels\/(n[1-5])/i);
    return match ? match[1].toLowerCase() : null;
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-[#DEF2FF] dark:bg-[#0d1117] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Desktop Floating Cream Left Icon Rail */}
      <aside
        aria-label="Primary Navigation"
        className="hidden md:flex fixed top-3 left-3 bottom-3 w-20 lg:w-56 z-40 flex-col justify-between bg-[#FFFDF6] dark:bg-[#161b22] backdrop-blur-md rounded-3xl border-2 border-sky-200/90 dark:border-slate-700/80 border-b-4 shadow-md px-2.5 lg:px-4 py-4"
      >
        <div className="space-y-6">
          {/* Brand Logo */}
          <NavLink
            to="/levels"
            className="flex items-center justify-center lg:justify-start gap-2.5 px-1.5 py-1 rounded-2xl hover:bg-emerald-500/10 transition-colors"
          >
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border-2 border-emerald-500/30 flex items-center justify-center shrink-0">
              <img src={logo} alt="Nihongo Playground" className="w-7 h-7 object-contain" />
            </div>
            <div className="hidden lg:block min-w-0">
              <div className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
                Nihongo
              </div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                JLPT Adventure
              </div>
            </div>
          </NavLink>

          {/* Navigation Links */}
          <nav className="space-y-1.5">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                title={item.label}
                className={({ isActive }) =>
                  `group flex items-center justify-center lg:justify-between gap-3 px-3 py-2.5 rounded-2xl border-2 text-sm font-bold transition-all ${
                    isActive
                      ? `${item.activeBg} border-b-4 shadow-xs`
                      : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-zinc-800/70'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className={item.iconColor}>{item.icon}</span>
                  <span className="hidden lg:inline truncate">{item.label}</span>
                </span>
                {item.badge && (
                  <span className="hidden lg:inline-flex px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold tracking-wide">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Bottom Profile Pill */}
        <div className="pt-3 border-t-2 border-border/60">
          {currentUser && (
            <NavLink
              to="/profile"
              title="Profile"
              className={({ isActive }) =>
                `flex items-center justify-center lg:justify-start gap-2.5 p-2 rounded-2xl border-2 transition-all ${
                  isActive
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                    : 'bg-background/70 border-border hover:border-emerald-500/40 text-slate-700 dark:text-slate-200'
                }`
              }
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center text-sm font-extrabold shrink-0 overflow-hidden shadow-xs">
                {currentUser.photoURL ? (
                  <img
                    src={currentUser.photoURL}
                    alt={currentUser.displayName || 'Avatar'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  userInitial
                )}
              </div>
              <div className="hidden lg:block min-w-0">
                <div className="text-xs font-extrabold truncate">
                  {currentUser.displayName || currentUser.email?.split('@')[0]}
                </div>
                <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  View Profile →
                </div>
              </div>
            </NavLink>
          )}
        </div>
      </aside>

      {/* Top Floating Cream Status Bar */}
      <header className="sticky top-0 z-30 md:pl-24 lg:pl-60 pt-2 md:pt-3 px-3 md:pr-5 bg-[#DEF2FF]/90 dark:bg-[#0d1117]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 md:px-5 h-14 md:h-16 rounded-2xl md:rounded-3xl bg-[#FFFDF6] dark:bg-[#161b22] border-2 border-sky-200/90 dark:border-slate-700/80 border-b-4 shadow-sm flex items-center justify-between gap-3">
          {/* Mobile Logo */}
          <NavLink to="/levels" className="flex md:hidden items-center gap-2 min-w-0">
            <img src={logo} alt="Logo" className="w-7 h-7 object-contain shrink-0" />
            <span className="font-extrabold text-sm tracking-tight truncate">Nihongo</span>
          </NavLink>

          {/* Desktop Quick JLPT World Switcher */}
          <div className="hidden md:flex items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground mr-1">
              Worlds:
            </span>
            {JLPT_LEVELS.map((lvl) => {
              const isSelected = activeLevel === lvl;
              return (
                <NavLink
                  key={lvl}
                  to={`/levels/${lvl}`}
                  className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border-2 transition-all ${
                    isSelected
                      ? 'bg-emerald-500 text-white border-emerald-600 border-b-[3px] shadow-xs'
                      : 'bg-card border-border text-slate-600 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-600'
                  }`}
                >
                  {lvl.toUpperCase()}
                </NavLink>
              );
            })}
          </div>

          {/* Right Adventure Status Pills */}
          <div className="flex items-center gap-2">
            <NavLink
              to="/check-level"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border-2 border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-extrabold hover:bg-amber-500/20 transition-colors"
              title="Days until next JLPT exam"
            >
              <span aria-hidden="true">⛩️</span>
              <span className="font-mono tabular-nums">
                {jlptCountdown.label} JLPT · {jlptCountdown.diffDays}d
              </span>
            </NavLink>

            <NavLink
              to="/srs-review"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border-2 border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold hover:bg-emerald-500/20 transition-colors"
            >
              <span aria-hidden="true">⚡</span>
              <span>SRS</span>
            </NavLink>

            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="content-overlay main-content-container flex-1 md:pl-24 lg:pl-60 pb-20 md:pb-8">
        <Outlet />
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-card/95 backdrop-blur-md border-t-2 border-border px-2 flex items-center justify-around"
      >
        {navItems.slice(0, 4).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition-colors ${
                isActive ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10' : 'text-muted-foreground'
              }`
            }
          >
            {item.icon}
            <span>{item.shortLabel}</span>
          </NavLink>
        ))}
        <NavLink
          to="/profile"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition-colors ${
              isActive ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10' : 'text-muted-foreground'
            }`
          }
        >
          <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-extrabold overflow-hidden">
            {currentUser?.photoURL ? (
              <img src={currentUser.photoURL} alt="Profile" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            ) : (
              userInitial
            )}
          </div>
          <span>Profile</span>
        </NavLink>
      </nav>
    </div>
  );
};

export default MainLayout;
