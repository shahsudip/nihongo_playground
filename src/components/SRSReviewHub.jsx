// src/components/SRSReviewHub.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebaseConfig';
import { useAuth } from '../context/AuthContext';
import { fetchUserSRSCards, calculateSRSStats } from '../utils/fsrsEngine';
import LoadingSpinner from '../utils/loading_spinner';

const LEVELS = [
  { id: 'N5', emoji: '🌸', name: 'Sakura Village', accent: 'emerald', gradient: 'from-emerald-400 to-teal-500' },
  { id: 'N4', emoji: '🎋', name: 'Bamboo Valley', accent: 'sky', gradient: 'from-sky-400 to-blue-500' },
  { id: 'N3', emoji: '⛩️', name: 'Torii Highlands', accent: 'amber', gradient: 'from-amber-400 to-orange-500' },
  { id: 'N2', emoji: '🏯', name: 'Pagoda Ridge', accent: 'violet', gradient: 'from-violet-400 to-purple-600' },
  { id: 'N1', emoji: '🗻', name: 'Fuji Summit', accent: 'rose', gradient: 'from-rose-400 to-red-600' },
];

const CATEGORY_TABS = [
  { key: 'all', label: 'All Decks', icon: '✨' },
  { key: 'vocabulary', label: 'Vocabulary', icon: '📖' },
  { key: 'kanji', label: 'Kanji', icon: '🈶' },
  { key: 'grammar', label: 'Grammar', icon: '📐' },
];

function getDeckTypeForCategory(category) {
  if (category === 'kanji') return 'kanji_list';
  if (category === 'grammar') return 'grammar_list';
  return 'vocabulary_list';
}

function getListRouteForCategory(lvlLower, category) {
  if (category === 'kanji') return `/levels/${lvlLower}/kanji-list`;
  if (category === 'grammar') return `/levels/${lvlLower}/grammar-list`;
  return `/levels/${lvlLower}/vocabulary-list`;
}

const SRSReviewHub = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const [loading, setLoading] = useState(true);
  const [srsCards, setSrsCards] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');

  const [stats, setStats] = useState({
    totalCards: 0,
    dueCount: 0,
    learningCount: 0,
    matureCount: 0,
    youngCount: 0,
    retentionRate: '100.0',
    avgStability: '0.0',
    avgDifficulty: '0.0',
  });

  const [categoryLevelCounts, setCategoryLevelCounts] = useState({
    all: { N5: { total: 0, due: 0 }, N4: { total: 0, due: 0 }, N3: { total: 0, due: 0 }, N2: { total: 0, due: 0 }, N1: { total: 0, due: 0 } },
    vocabulary: { N5: { total: 0, due: 0 }, N4: { total: 0, due: 0 }, N3: { total: 0, due: 0 }, N2: { total: 0, due: 0 }, N1: { total: 0, due: 0 } },
    kanji: { N5: { total: 0, due: 0 }, N4: { total: 0, due: 0 }, N3: { total: 0, due: 0 }, N2: { total: 0, due: 0 }, N1: { total: 0, due: 0 } },
    grammar: { N5: { total: 0, due: 0 }, N4: { total: 0, due: 0 }, N3: { total: 0, due: 0 }, N2: { total: 0, due: 0 }, N1: { total: 0, due: 0 } },
  });

  useEffect(() => {
    async function loadSRSData() {
      if (!currentUser) {
        setLoading(false);
        return;
      }

      try {
        const cards = await fetchUserSRSCards(db, currentUser.uid);
        setSrsCards(cards);
        setStats(calculateSRSStats(cards));

        const counts = {
          all: { N5: { total: 0, due: 0 }, N4: { total: 0, due: 0 }, N3: { total: 0, due: 0 }, N2: { total: 0, due: 0 }, N1: { total: 0, due: 0 } },
          vocabulary: { N5: { total: 0, due: 0 }, N4: { total: 0, due: 0 }, N3: { total: 0, due: 0 }, N2: { total: 0, due: 0 }, N1: { total: 0, due: 0 } },
          kanji: { N5: { total: 0, due: 0 }, N4: { total: 0, due: 0 }, N3: { total: 0, due: 0 }, N2: { total: 0, due: 0 }, N1: { total: 0, due: 0 } },
          grammar: { N5: { total: 0, due: 0 }, N4: { total: 0, due: 0 }, N3: { total: 0, due: 0 }, N2: { total: 0, due: 0 }, N1: { total: 0, due: 0 } },
        };

        const now = new Date();
        cards.forEach((c) => {
          const lvl = (c.level || 'N5').toUpperCase();
          let cat = c.category || 'vocabulary';
          if (c.id?.startsWith('kanji-')) cat = 'kanji';
          else if (c.id?.startsWith('grammar-')) cat = 'grammar';
          else if (c.id?.startsWith('vocab-')) cat = 'vocabulary';

          const isDue = new Date(c.due || 0) <= now;

          if (counts.all[lvl]) {
            counts.all[lvl].total += 1;
            if (isDue) counts.all[lvl].due += 1;
          }
          if (counts[cat] && counts[cat][lvl]) {
            counts[cat][lvl].total += 1;
            if (isDue) counts[cat][lvl].due += 1;
          }
        });

        setCategoryLevelCounts(counts);
      } catch (err) {
        console.error('Error loading SRS data:', err);
      } finally {
        setLoading(false);
      }
    }

    loadSRSData();
  }, [currentUser]);

  // 7-day upcoming review forecast computed from real FSRS due dates
  const forecastDays = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const buckets = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(todayStart);
      d.setDate(todayStart.getDate() + i);
      return {
        label: i === 0 ? 'Today' : dayNames[d.getDay()],
        count: 0,
        isToday: i === 0,
      };
    });

    srsCards.forEach((c) => {
      if (!c.due) return;
      const dueDate = new Date(c.due);
      const diffDays = Math.floor((dueDate.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays <= 0) {
        buckets[0].count += 1;
      } else if (diffDays < 7) {
        buckets[diffDays].count += 1;
      }
    });

    const maxCount = Math.max(1, ...buckets.map((b) => b.count));
    return buckets.map((b) => ({
      ...b,
      heightPct: Math.max(12, Math.round((b.count / maxCount) * 100)),
    }));
  }, [srsCards]);

  // Find the best deck to launch for the 1-click "Review All Due" hero CTA
  const topDueTarget = useMemo(() => {
    const cats = ['vocabulary', 'kanji', 'grammar'];
    let best = null;
    for (const lvl of LEVELS) {
      for (const cat of cats) {
        const due = categoryLevelCounts[cat]?.[lvl.id]?.due || 0;
        if (!best || due > best.due) {
          best = { level: lvl.id, category: cat, due };
        }
      }
    }
    return best && best.due > 0 ? best : { level: 'N5', category: 'vocabulary', due: 0 };
  }, [categoryLevelCounts]);

  if (loading) return <LoadingSpinner />;

  const activeLevelCounts = categoryLevelCounts[selectedCategory] || categoryLevelCounts.all;
  const mascotUrl = `${import.meta.env.BASE_URL}images/mascots/${
    stats.dueCount === 0 && stats.totalCards > 0 ? 'shiba_victory_3d.jpg' : 'shiba_studying_3d.jpg'
  }`;

  const reviewedTodayGoal = Math.max(20, stats.dueCount);
  const completedToday = Math.max(0, reviewedTodayGoal - stats.dueCount);
  const dailyProgressPct = Math.min(100, Math.round((completedToday / reviewedTodayGoal) * 100));

  return (
    <div className="min-h-screen bg-background text-foreground pb-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 space-y-6">
        {/* Top Hero Quest Card with 3D Shiba Sensei */}
        <div className="quest-card bg-card border-emerald-400/50 dark:border-emerald-500/35 p-5 sm:p-6 shadow-md">
          <div className="flex flex-col md:flex-row items-center gap-5">
            <div className="shrink-0 relative">
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl overflow-hidden border-4 border-amber-300/70 dark:border-amber-500/40 shadow-md bg-[#FFFDF8]">
                <img
                  src={mascotUrl}
                  alt="Shiba Sensei 3D Mascot"
                  className="w-full h-full object-cover"
                />
              </div>
              <span className="absolute -bottom-2 -right-2 px-2.5 py-0.5 rounded-full bg-amber-400 text-amber-950 text-[10px] font-black shadow-xs border-2 border-card">
                FSRS v5
              </span>
            </div>

            <div className="flex-1 text-center md:text-left space-y-2.5 w-full">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Optimal 90% Retention Engine</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight">
                {stats.dueCount > 0
                  ? `Daily Memory Quest — ${stats.dueCount} Cards Due`
                  : 'All Caught Up! Ready for Fresh Cards?'}
              </h1>

              <p className="text-xs sm:text-sm text-muted-foreground font-medium">
                Scientific FSRS spaced repetition for Vocabulary, Kanji &amp; Grammar — review right before you forget.
              </p>

              {/* Daily Goal Progress Bar */}
              <div className="max-w-md mx-auto md:mx-0 space-y-1 pt-0.5">
                <div className="flex items-center justify-between text-[11px] font-extrabold">
                  <span className="text-emerald-700 dark:text-emerald-400">
                    Today&apos;s Review Progress
                  </span>
                  <span className="font-mono text-muted-foreground">
                    {stats.dueCount === 0 ? '100% Complete 🎉' : `${dailyProgressPct}%`}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden border border-border">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400 transition-all duration-500"
                    style={{ width: `${stats.dueCount === 0 ? 100 : Math.max(8, dailyProgressPct)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Hero Actions */}
            <div className="flex flex-col gap-2.5 w-full md:w-auto shrink-0">
              <button
                type="button"
                onClick={() =>
                  navigate(
                    `/flashcards/${topDueTarget.level.toLowerCase()}/${getDeckTypeForCategory(
                      topDueTarget.category
                    )}/0?mode=srs`
                  )
                }
                className={`btn-quest px-5 py-3 text-sm whitespace-nowrap ${
                  stats.dueCount > 0 ? 'btn-quest-emerald' : 'btn-quest-sky'
                }`}
              >
                <span>⚡</span>
                <span>
                  {stats.dueCount > 0
                    ? `Review ${topDueTarget.level} Due (${topDueTarget.due})`
                    : 'Start Fresh Study'}
                </span>
                <span>→</span>
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/anki-decks')}
                  className="flex-1 btn-quest btn-quest-white px-3 py-2 text-xs"
                >
                  <span>🎴</span>
                  <span>Anki Decks</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/levels')}
                  className="flex-1 btn-quest btn-quest-white px-3 py-2 text-xs"
                >
                  <span>🗺️</span>
                  <span>Islands</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Tactile Summary Stat Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          <div className="quest-card bg-card border-rose-400/50 dark:border-rose-500/35 p-4 relative overflow-hidden">
            <div className="text-[11px] font-black text-rose-600 dark:text-rose-400 uppercase tracking-wider">
              Due Now
            </div>
            <div className="text-3xl font-black text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
              {stats.dueCount}
            </div>
            <div className="text-[11px] text-muted-foreground font-semibold mt-0.5">
              Ready for recall
            </div>
            <span className="absolute top-3 right-3 text-2xl opacity-35" aria-hidden="true">⏰</span>
          </div>

          <div className="quest-card bg-card border-amber-400/50 dark:border-amber-500/35 p-4 relative overflow-hidden">
            <div className="text-[11px] font-black text-amber-600 dark:text-amber-400 uppercase tracking-wider">
              In Learning
            </div>
            <div className="text-3xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
              {stats.learningCount}
            </div>
            <div className="text-[11px] text-muted-foreground font-semibold mt-0.5">
              Short-term memory
            </div>
            <span className="absolute top-3 right-3 text-2xl opacity-35" aria-hidden="true">⚡</span>
          </div>

          <div className="quest-card bg-card border-emerald-400/50 dark:border-emerald-500/35 p-4 relative overflow-hidden">
            <div className="text-[11px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
              Mastered
            </div>
            <div className="text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
              {stats.matureCount}
            </div>
            <div className="text-[11px] text-muted-foreground font-semibold mt-0.5">
              Stability &ge; 21 days
            </div>
            <span className="absolute top-3 right-3 text-2xl opacity-35" aria-hidden="true">🧠</span>
          </div>

          <div className="quest-card bg-card border-sky-400/50 dark:border-sky-500/35 p-4 relative overflow-hidden">
            <div className="text-[11px] font-black text-sky-600 dark:text-sky-400 uppercase tracking-wider">
              Retention Rate
            </div>
            <div className="text-3xl font-black text-sky-600 dark:text-sky-400 mt-1 tabular-nums">
              {stats.retentionRate}%
            </div>
            <div className="text-[11px] text-muted-foreground font-semibold mt-0.5">
              Target: 90.0%
            </div>
            <span className="absolute top-3 right-3 text-2xl opacity-35" aria-hidden="true">🎯</span>
          </div>
        </div>

        {/* 7-Day Upcoming Review Forecast */}
        <div className="quest-card bg-card border-border p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-black text-foreground flex items-center gap-1.5">
                <span aria-hidden="true">📅</span>
                <span>7-Day Review Forecast</span>
              </h2>
              <p className="text-[11px] text-muted-foreground font-medium">
                Scheduled FSRS reviews across the next 7 days
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[11px] font-extrabold font-mono">
              {stats.totalCards} Total Cards
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-24 pt-2">
            {forecastDays.map((day) => (
              <div key={day.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="text-[11px] font-black tabular-nums text-foreground">
                  {day.count}
                </span>
                <div className="w-full max-w-[42px] h-14 bg-slate-100 dark:bg-slate-800/80 rounded-xl flex items-end overflow-hidden p-0.5">
                  <div
                    className={`w-full rounded-lg transition-all duration-500 ${
                      day.isToday
                        ? 'bg-gradient-to-t from-rose-500 to-amber-400'
                        : 'bg-gradient-to-t from-sky-500 to-emerald-400'
                    }`}
                    style={{ height: `${day.count > 0 ? day.heightPct : 10}%`, opacity: day.count > 0 ? 1 : 0.35 }}
                  />
                </div>
                <span
                  className={`text-[10px] font-extrabold ${
                    day.isToday ? 'text-rose-600 dark:text-rose-400' : 'text-muted-foreground'
                  }`}
                >
                  {day.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* JLPT Memory Decks + Unlocked Category Tabs */}
        <div className="quest-card bg-card border-border p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
            <div>
              <h2 className="text-lg font-black text-foreground">JLPT Memory Decks</h2>
              <p className="text-xs text-muted-foreground font-medium">
                Switch between Vocabulary, Kanji &amp; Grammar decks to launch FSRS reviews
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-background border border-border">
              {CATEGORY_TABS.map((tab) => {
                const isActive = selectedCategory === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSelectedCategory(tab.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer ${
                      isActive
                        ? 'bg-emerald-500 text-white shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <span aria-hidden="true">{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {LEVELS.map((lvl) => {
              const lvlLower = lvl.id.toLowerCase();
              const lvlData = activeLevelCounts[lvl.id] || { total: 0, due: 0 };
              const hasDue = lvlData.due > 0;
              const deckCategory = selectedCategory === 'all' ? 'vocabulary' : selectedCategory;
              const deckType = getDeckTypeForCategory(deckCategory);
              const listRoute = getListRouteForCategory(lvlLower, deckCategory);
              const vocabDue = categoryLevelCounts.vocabulary[lvl.id]?.due || 0;
              const kanjiDue = categoryLevelCounts.kanji[lvl.id]?.due || 0;
              const grammarDue = categoryLevelCounts.grammar[lvl.id]?.due || 0;
              const masteredPct =
                lvlData.total > 0
                  ? Math.round(((lvlData.total - lvlData.due) / lvlData.total) * 100)
                  : 0;

              return (
                <div
                  key={lvl.id}
                  className={`quest-card bg-background p-4 flex flex-col justify-between transition-all ${
                    hasDue
                      ? 'border-rose-400/70 dark:border-rose-500/50'
                      : 'border-border'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${lvl.gradient} text-white font-black text-base flex items-center justify-center shadow-xs`}
                        >
                          {lvl.emoji}
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-lg font-black text-foreground">{lvl.id}</span>
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-lg bg-card border border-border text-muted-foreground">
                              {selectedCategory === 'all' ? 'All Skills' : selectedCategory}
                            </span>
                          </div>
                          <div className="text-[11px] font-bold text-muted-foreground">{lvl.name}</div>
                        </div>
                      </div>

                      {hasDue ? (
                        <span className="px-2.5 py-1 rounded-full bg-rose-500 text-white font-black text-[11px] shadow-xs">
                          {lvlData.due} Due
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold text-[11px]">
                          Up to date
                        </span>
                      )}
                    </div>

                    {/* Mini breakdown chips when viewing All */}
                    {selectedCategory === 'all' && (
                      <div className="flex flex-wrap gap-1.5 mb-3 text-[10px] font-extrabold">
                        <span className="px-2 py-0.5 rounded-lg bg-card border border-border text-foreground">
                          📖 Vocab: {vocabDue} due
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-card border border-border text-foreground">
                          🈶 Kanji: {kanjiDue} due
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-card border border-border text-foreground">
                          📐 Gram: {grammarDue} due
                        </span>
                      </div>
                    )}

                    {/* Progress bar */}
                    <div className="space-y-1 mb-4">
                      <div className="flex justify-between text-[11px] font-bold text-muted-foreground">
                        <span>Studied: {lvlData.total}</span>
                        <span>Ready: {lvlData.due}</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${lvl.gradient}`}
                          style={{ width: `${Math.max(lvlData.total > 0 ? 10 : 0, masteredPct)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="space-y-2 pt-2 border-t border-border">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/flashcards/${lvlLower}/${deckType}/0?mode=srs`)}
                        className={`flex-1 btn-quest py-2 text-xs ${
                          hasDue ? 'btn-quest-coral' : 'btn-quest-emerald'
                        }`}
                      >
                        {hasDue ? `Review Due (${lvlData.due})` : 'Study Flashcards'}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(listRoute)}
                        className="btn-quest btn-quest-white px-3 py-2 text-xs"
                        title="Browse full list"
                      >
                        List
                      </button>
                    </div>
                    {selectedCategory === 'all' && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/flashcards/${lvlLower}/kanji_list/0?mode=srs`)}
                          className="py-1.5 rounded-xl bg-card border border-border hover:border-amber-400 text-[11px] font-extrabold text-foreground transition-colors cursor-pointer"
                        >
                          🈶 Kanji SRS
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/flashcards/${lvlLower}/grammar_list/0?mode=srs`)}
                          className="py-1.5 rounded-xl bg-card border border-border hover:border-sky-400 text-[11px] font-extrabold text-foreground transition-colors cursor-pointer"
                        >
                          📐 Grammar SRS
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* FSRS Quick Guide */}
        <div className="quest-card bg-card border-sky-400/40 dark:border-sky-500/30 p-5 text-sm">
          <h3 className="text-sm font-black text-foreground mb-2.5 flex items-center gap-2">
            <span aria-hidden="true">💡</span>
            <span>Pro FSRS Study Tips</span>
          </h3>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs text-muted-foreground leading-relaxed font-medium">
            <li className="flex items-start gap-2">
              <span className="text-emerald-500 font-black">•</span>
              <span>
                <strong className="text-foreground">Don&apos;t Fear &quot;Again&quot;:</strong> Pressing Again reschedules cleanly without wiping your history.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-emerald-500 font-black">•</span>
              <span>
                <strong className="text-foreground">True Recall Mode:</strong> Use <em>Hide Reading</em> on flashcards to test real Kanji reading memory.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-emerald-500 font-black">•</span>
              <span>
                <strong className="text-foreground">Keyboard Flow:</strong> <kbd className="px-1.5 py-0.5 rounded bg-background border border-border font-mono text-[10px]">Space</kbd> Flip · <kbd className="px-1.5 py-0.5 rounded bg-background border border-border font-mono text-[10px]">1-4</kbd> Rate · <kbd className="px-1.5 py-0.5 rounded bg-background border border-border font-mono text-[10px]">Z</kbd> Undo · <kbd className="px-1.5 py-0.5 rounded bg-background border border-border font-mono text-[10px]">R</kbd> Audio.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-emerald-500 font-black">•</span>
              <span>
                <strong className="text-foreground">Mobile Swipes:</strong> Flip the card, then swipe <strong>Left</strong> (Again) or <strong>Right</strong> (Good).
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default SRSReviewHub;
