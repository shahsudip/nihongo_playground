import React, { useEffect, useState } from 'react';
import Toast from './ui/Toast.jsx';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import logo from '../assets/logo_transparent.png';
import ThemeToggle from './ThemeToggle.jsx';
import { MountFujiToriiBackdrop, ShibaSenseiIllustration } from './ui/AdventureArtwork.jsx';

const SAMPLE_QUESTS = [
  {
    level: 'N5',
    category: 'Kanji Reading',
    prompt: '朝ごはんを「食べる」。',
    highlight: '食べる',
    options: ['たべる', 'のむ', 'みる', 'いく'],
    correctIndex: 0,
    note: '食べる (たべる) means "to eat".',
  },
  {
    level: 'N3',
    category: 'Vocabulary',
    prompt: '日本での生活はいい「経験」になった。',
    highlight: '経験',
    options: ['きょうけん', 'けいけん', 'けいかん', 'きゅうけん'],
    correctIndex: 1,
    note: '経験 (けいけん) means "experience".',
  },
  {
    level: 'N3',
    category: 'Grammar',
    prompt: '雨が降っている（　　）、出かけた。',
    highlight: '（　　）',
    options: ['ので', 'から', 'のに', 'ために'],
    correctIndex: 2,
    note: '～のに expresses "even though / despite".',
  },
];

const featureQuests = [
  {
    emoji: '📖',
    title: 'Digitized Textbooks',
    desc: 'Shin Kanzen Master, Speed Master & Sou Matome with native audio.',
    accent: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  {
    emoji: '🗂️',
    title: 'Anki & .apkg Reader',
    desc: 'Study Core decks or drop any custom .apkg directly in your browser.',
    accent: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
  },
  {
    emoji: '⚡',
    title: 'FSRS-5 Memory Engine',
    desc: 'Smart spaced repetition scheduling that maximizes daily retention.',
    accent: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
  },
  {
    emoji: '⛩️',
    title: '68+ Real Past Exams',
    desc: 'Official JLPT 2010–2025 papers, timed mocks & 4-week sprints.',
    accent: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
];

const levelBadges = [
  { lvl: 'N5', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30' },
  { lvl: 'N4', cls: 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30' },
  { lvl: 'N3', cls: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30' },
  { lvl: 'N2', cls: 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30' },
  { lvl: 'N1', cls: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30' },
];

const LandingPage = () => {
  const { loginWithGoogle, currentUser } = useAuth();
  const [toastMessage, setToastMessage] = useState(null);
  const [questIdx, setQuestIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState(null);
  const [xp, setXp] = useState(50);
  const navigate = useNavigate();

  useEffect(() => {
    if (currentUser) {
      navigate('/levels');
    }
  }, [currentUser, navigate]);

  const handleGoogleSignIn = async () => {
    try {
      await loginWithGoogle();
    } catch (error) {
      console.error('Failed to log in with Google', error);
      setToastMessage('Sign-in was cancelled or failed. Please try again.');
    }
  };

  const activeQuest = SAMPLE_QUESTS[questIdx];
  const isAnswered = selectedOpt !== null;
  const isCorrect = selectedOpt === activeQuest.correctIndex;

  const handlePickOption = (idx) => {
    if (isAnswered) return;
    setSelectedOpt(idx);
    if (idx === activeQuest.correctIndex) {
      setXp((prev) => prev + 50);
    }
  };

  const handleNextSample = () => {
    setSelectedOpt(null);
    setQuestIdx((prev) => (prev + 1) % SAMPLE_QUESTS.length);
  };

  return (
    <div className="relative min-h-screen w-full flex flex-col justify-between bg-background text-foreground overflow-x-hidden">
      <MountFujiToriiBackdrop />

      {/* Top Navigation */}
      <header className="relative z-10 w-full px-5 sm:px-8 md:px-12 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white/90 dark:bg-slate-900/90 border-2 border-emerald-500/30 shadow-xs flex items-center justify-center">
              <img src={logo} alt="Nihongo Playground" className="w-7 h-7 object-contain" />
            </div>
            <div>
              <div className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
                Nihongo Playground
              </div>
              <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                JLPT Adventure Dojo
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="hidden sm:inline-flex btn-quest btn-quest-white px-4 py-2 text-xs"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero Section */}
      <main className="relative z-10 flex-1 flex flex-col justify-center px-5 sm:px-8 md:px-12 py-4 md:py-6 w-full max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Column: Gamified Adventure Headline & Chunky 3D CTAs */}
          <div className="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 dark:bg-slate-900/80 border-2 border-emerald-400/50 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold shadow-xs mb-4">
              <span aria-hidden="true">⛩️</span>
              <span>Complete JLPT Adventure · N5 to N1</span>
            </div>

            <h1 className="text-3xl sm:text-5xl xl:text-[3.4rem] font-black tracking-tight text-slate-900 dark:text-white leading-[1.08] mb-4">
              Level Up Your Japanese,{' '}
              <span className="text-emerald-600 dark:text-emerald-400">
                One Quest at a Time!
              </span>
            </h1>

            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 max-w-xl leading-relaxed mb-6 font-medium">
              Explore winding N5–N1 study islands, conquer 68+ official JLPT past papers, read digitized Shin Kanzen &amp; Speed Master books, and train daily with FSRS-5 &amp; Anki.
            </p>

            {/* Chunky 3D Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto mb-6">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="w-full sm:w-auto btn-quest btn-quest-emerald px-7 py-3.5 text-sm sm:text-base shadow-sm"
              >
                <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                </span>
                <span>Start Free with Google</span>
              </button>

              <button
                type="button"
                onClick={handleNextSample}
                className="w-full sm:w-auto btn-quest btn-quest-coral px-5 py-3.5 text-sm sm:text-base shadow-sm"
              >
                <span aria-hidden="true">⚡</span>
                <span>Next Sample Quest</span>
              </button>
            </div>

            {/* Colorful Level Pills */}
            <div className="flex items-center gap-2 flex-wrap justify-center lg:justify-start">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                5 Islands:
              </span>
              {levelBadges.map((item) => (
                <span
                  key={item.lvl}
                  className={`px-3 py-1 rounded-xl border-2 text-xs font-extrabold ${item.cls}`}
                >
                  {item.lvl}
                </span>
              ))}
            </div>
          </div>

          {/* Right Column: Interactive 10-Second JLPT Quest Card + Shiba Sensei */}
          <div className="lg:col-span-5 relative flex flex-col items-center">
            <div className="w-full max-w-md quest-card bg-white/95 dark:bg-slate-900/95 border-emerald-400/60 dark:border-emerald-500/40 shadow-xl p-5 sm:p-6 relative">
              {/* Top Quest Bar */}
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-xl bg-emerald-500 text-white text-xs font-extrabold">
                    {activeQuest.level}
                  </span>
                  <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300">
                    10-Second JLPT Quest
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-extrabold">
                  <span className="px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-mono tabular-nums">
                    ★ {xp} XP
                  </span>
                </div>
              </div>

              {/* Shiba Sensei + Prompt */}
              <div className="flex items-center gap-3 mb-4 p-3.5 rounded-2xl bg-sky-50/80 dark:bg-slate-800/80 border-2 border-sky-200/80 dark:border-slate-700">
                <ShibaSenseiIllustration
                  className="w-16 h-16 shrink-0"
                  mood={isAnswered && isCorrect ? 'excited' : 'happy'}
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                    {activeQuest.category} · Q{questIdx + 1}/{SAMPLE_QUESTS.length}
                  </div>
                  <div className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white japanese-text leading-snug mt-0.5">
                    {activeQuest.prompt}
                  </div>
                </div>
              </div>

              {/* 4 Tactile Option Buttons */}
              <div className="grid grid-cols-2 gap-2.5 mb-3">
                {activeQuest.options.map((opt, idx) => {
                  let styleCls =
                    'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 border-b-slate-300 dark:border-b-slate-950 text-slate-800 dark:text-slate-100 hover:border-emerald-400';

                  if (isAnswered) {
                    if (idx === activeQuest.correctIndex) {
                      styleCls =
                        'bg-emerald-500 border-emerald-600 border-b-emerald-700 text-white';
                    } else if (idx === selectedOpt) {
                      styleCls =
                        'bg-rose-500 border-rose-600 border-b-rose-700 text-white';
                    } else {
                      styleCls =
                        'bg-slate-100/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-400 opacity-70';
                    }
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handlePickOption(idx)}
                      className={`px-3 py-2.5 rounded-2xl border-2 border-b-4 text-sm font-extrabold japanese-text transition-all cursor-pointer active:translate-y-[1px] ${styleCls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {/* Instant Feedback Banner */}
              {isAnswered ? (
                <div
                  className={`p-3 rounded-2xl border-2 flex items-center justify-between gap-2 text-xs font-bold ${
                    isCorrect
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400 text-emerald-900 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-500/15 border-rose-400 text-rose-900 dark:text-rose-200'
                  }`}
                >
                  <div>
                    <div className="font-extrabold">
                      {isCorrect ? '🎉 正解 Correct! +50 XP' : '💡 Almost! Keep going!'}
                    </div>
                    <div className="font-medium opacity-90 mt-0.5">{activeQuest.note}</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleNextSample}
                    className="shrink-0 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-extrabold cursor-pointer"
                  >
                    Next →
                  </button>
                </div>
              ) : (
                <div className="text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Tap an answer to earn +50 XP with Shiba Sensei!
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom 4-Tile Adventure Feature Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-8">
          {featureQuests.map((feat) => (
            <div
              key={feat.title}
              className="quest-card bg-white/90 dark:bg-slate-900/90 border-slate-200/90 dark:border-slate-700/80 p-3.5 sm:p-4 backdrop-blur-sm"
            >
              <div className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border-2 text-lg mb-2 ${feat.accent}`}>
                <span aria-hidden="true">{feat.emoji}</span>
              </div>
              <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                {feat.title}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                {feat.desc}
              </p>
            </div>
          ))}
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full px-6 md:px-12 py-3 border-t border-border/50 bg-white/60 dark:bg-slate-950/60 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 font-medium">
          <div className="flex items-center gap-2">
            <img src={logo} alt="Logo" className="w-4 h-4 object-contain" />
            <span className="font-extrabold text-slate-900 dark:text-white">Nihongo Playground</span>
          </div>
          <p>© {new Date().getFullYear()} Nihongo Playground · Free JLPT Adventure Platform</p>
        </div>
      </footer>

      <Toast message={toastMessage} type="error" onClose={() => setToastMessage(null)} />
    </div>
  );
};

export default LandingPage;
