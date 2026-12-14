// src/components/SRSReviewHub.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../firebaseConfig';
import { useAuth } from '../context/AuthContext';
import { fetchUserSRSCards, calculateSRSStats } from '../utils/fsrsEngine';
import LoadingSpinner from '../utils/loading_spinner';

const LEVELS = [
  { id: 'N5', emoji: '🌸', name: 'Sakura Village', gradient: 'from-emerald-400 to-teal-500' },
  { id: 'N4', emoji: '🎋', name: 'Bamboo Valley', gradient: 'from-sky-400 to-blue-500' },
  { id: 'N3', emoji: '⛩️', name: 'Torii Highlands', gradient: 'from-amber-400 to-orange-500' },
  { id: 'N2', emoji: '🏯', name: 'Pagoda Ridge', gradient: 'from-violet-400 to-purple-600' },
  { id: 'N1', emoji: '🗻', name: 'Fuji Summit', gradient: 'from-rose-400 to-red-600' },
];

function getInitialLevel(searchParams) {
  const fromUrl = (searchParams.get('level') || '').toUpperCase();
  if (LEVELS.some((l) => l.id === fromUrl)) return fromUrl;
  try {
    const saved = (localStorage.getItem('srs_selected_level') || '').toUpperCase();
    if (LEVELS.some((l) => l.id === saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'N3';
}

function getCardCategory(c) {
  if (c.id?.startsWith('kanji-')) return 'kanji';
  if (c.id?.startsWith('vocab-')) return 'vocabulary';
  if (c.id?.startsWith('grammar-')) return 'grammar';
  return c.category || 'vocabulary';
}

const SRSReviewHub = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentUser } = useAuth();

  const [loading, setLoading] = useState(true);
  const [srsCards, setSrsCards] = useState([]);
  const [selectedLevel, setSelectedLevel] = useState(() => getInitialLevel(searchParams));

  const handleSelectLevel = (lvlId) => {
    setSelectedLevel(lvlId);
    try {
      localStorage.setItem('srs_selected_level', lvlId);
    } catch {
      // ignore storage errors
    }
    setSearchParams({ level: lvlId }, { replace: true });
  };

  useEffect(() => {
    async function loadSRSData() {
      if (!currentUser) {
        setLoading(false);
        return;
      }
      try {
        const cards = await fetchUserSRSCards(db, currentUser.uid);
        setSrsCards(cards);
      } catch (err) {
        console.error('Error loading SRS data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadSRSData();
  }, [currentUser]);

  // Filter strictly to ONLY the selected level (Vocabulary + Kanji only — never leaks N5 into N3!)
  const levelCards = useMemo(() => {
    return srsCards.filter((c) => {
      const lvl = (c.level || '').toUpperCase();
      const cat = getCardCategory(c);
      return lvl === selectedLevel && (cat === 'vocabulary' || cat === 'kanji');
    });
  }, [srsCards, selectedLevel]);

  // Per-level FSRS stats
  const levelStats = useMemo(() => calculateSRSStats(levelCards), [levelCards]);

  // Per-level breakdown for Vocabulary vs Kanji
  const deckCounts = useMemo(() => {
    const now = new Date();
    const out = {
      vocabulary: { total: 0, due: 0, mature: 0 },
      kanji: { total: 0, due: 0, mature: 0 },
    };
    levelCards.forEach((c) => {
      const cat = getCardCategory(c);
      if (!out[cat]) return;
      out[cat].total += 1;
      if (new Date(c.due || 0) <= now) out[cat].due += 1;
      if ((c.stability || 0) >= 21) out[cat].mature += 1;
    });
    return out;
  }, [levelCards]);

  // 7-day forecast strictly for selectedLevel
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

    levelCards.forEach((c) => {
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
  }, [levelCards]);

  // Primary due category within ONLY the selected level
  const primaryHeroCategory = deckCounts.kanji.due > deckCounts.vocabulary.due ? 'kanji' : 'vocabulary';
  const primaryHeroDeckType = primaryHeroCategory === 'kanji' ? 'kanji_list' : 'vocabulary_list';
  const primaryHeroDue = deckCounts[primaryHeroCategory].due;

  if (loading) return <LoadingSpinner />;

  const activeLevelMeta = LEVELS.find((l) => l.id === selectedLevel) || LEVELS[2];
  const lvlLower = selectedLevel.toLowerCase();
  const mascotUrl = `${import.meta.env.BASE_URL}images/mascots/${
    levelStats.dueCount === 0 && levelStats.totalCards > 0 ? 'shiba_victory_3d.jpg' : 'shiba_studying_3d.jpg'
  }`;

  const reviewedTodayGoal = Math.max(20, levelStats.dueCount);
  const completedToday = Math.max(0, reviewedTodayGoal - levelStats.dueCount);
  const dailyProgressPct = Math.min(100, Math.round((completedToday / reviewedTodayGoal) * 100));

  const levelDecks = [
    {
      key: 'vocabulary',
      title: `${selectedLevel} Vocabulary List`,
      subtitle: 'Contextual words, readings & AI situation visuals',
      icon: '📖',
      deckType: 'vocabulary_list',
      listRoute: `/levels/${lvlLower}/vocabulary-list`,
      gradient: 'from-emerald-400 to-teal-500',
      counts: deckCounts.vocabulary,
    },
    {
      key: 'kanji',
      title: `${selectedLevel} Kanji List`,
      subtitle: 'Kanji recall, On/Kun readings & auto-drawing strokes',
      icon: '🈶',
      deckType: 'kanji_list',
      listRoute: `/levels/${lvlLower}/kanji-list`,
      gradient: 'from-amber-400 to-orange-500',
      counts: deckCounts.kanji,
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground pb-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 space-y-6">
        {/* Level Switcher Bar — Strictly scopes entire SRS Hub to the chosen level */}
        <div className="quest-card bg-card border-border p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 pl-1">
            <span className="text-lg" aria-hidden="true">{activeLevelMeta.emoji}</span>
            <div>
              <div className="text-xs font-black text-foreground uppercase tracking-wide">
                JLPT {selectedLevel} SRS Space
              </div>
              <div className="text-[11px] font-medium text-muted-foreground">
                Showing only {selectedLevel} Vocabulary &amp; Kanji progress
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {LEVELS.map((lvl) => {
              const isActive = lvl.id === selectedLevel;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => handleSelectLevel(lvl.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer border-2 ${
                    isActive
                      ? `bg-gradient-to-r ${lvl.gradient} text-white border-transparent shadow-sm`
                      : 'bg-background text-muted-foreground border-border hover:text-foreground'
                  }`}
                >
                  <span aria-hidden="true">{lvl.emoji}</span>
                  <span>{lvl.id}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Level-Scoped Hero Quest Card with 3D Shiba Sensei */}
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
                {selectedLevel} · FSRS
              </span>
            </div>

            <div className="flex-1 text-center md:text-left space-y-2.5 w-full">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>{selectedLevel} {activeLevelMeta.name}</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight">
                {levelStats.dueCount > 0
                  ? `${selectedLevel} Memory Quest — ${levelStats.dueCount} Cards Due`
                  : `${selectedLevel} All Caught Up! Ready for Fresh Cards?`}
              </h1>

              <p className="text-xs sm:text-sm text-muted-foreground font-medium">
                Dedicated FSRS spaced repetition strictly for your JLPT {selectedLevel} Vocabulary &amp; Kanji lists.
              </p>

              {/* Daily Goal Progress Bar */}
              <div className="max-w-md mx-auto md:mx-0 space-y-1 pt-0.5">
                <div className="flex items-center justify-between text-[11px] font-extrabold">
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {selectedLevel} Review Progress
                  </span>
                  <span className="font-mono text-muted-foreground">
                    {levelStats.dueCount === 0 ? '100% Complete 🎉' : `${dailyProgressPct}%`}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden border border-border">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${activeLevelMeta.gradient} transition-all duration-500`}
                    style={{ width: `${levelStats.dueCount === 0 ? 100 : Math.max(8, dailyProgressPct)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Hero Actions (Strictly for selectedLevel!) */}
            <div className="flex flex-col gap-2.5 w-full md:w-auto shrink-0">
              <button
                type="button"
                onClick={() => navigate(`/flashcards/${lvlLower}/${primaryHeroDeckType}/0?mode=srs`)}
                className={`btn-quest px-5 py-3 text-sm whitespace-nowrap ${
                  primaryHeroDue > 0 ? 'btn-quest-emerald' : 'btn-quest-sky'
                }`}
              >
                <span>⚡</span>
                <span>
                  {primaryHeroDue > 0
                    ? `Review ${selectedLevel} ${primaryHeroCategory === 'kanji' ? 'Kanji' : 'Vocab'} (${primaryHeroDue})`
                    : `Study ${selectedLevel} Flashcards`}
                </span>
                <span>→</span>
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/flashcards/${lvlLower}/vocabulary_list/0?mode=srs`)}
                  className="flex-1 btn-quest btn-quest-white px-3 py-2 text-xs"
                >
                  <span>📖</span>
                  <span>{selectedLevel} Vocab</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/flashcards/${lvlLower}/kanji_list/0?mode=srs`)}
                  className="flex-1 btn-quest btn-quest-white px-3 py-2 text-xs"
                >
                  <span>🈶</span>
                  <span>{selectedLevel} Kanji</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Level-Scoped Stat Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          <div className="quest-card bg-card border-rose-400/50 dark:border-rose-500/35 p-4 relative overflow-hidden">
            <div className="text-[11px] font-black text-rose-600 dark:text-rose-400 uppercase tracking-wider">
              {selectedLevel} Due Now
            </div>
            <div className="text-3xl font-black text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
              {levelStats.dueCount}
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
              {levelStats.learningCount}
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
              {levelStats.matureCount}
            </div>
            <div className="text-[11px] text-muted-foreground font-semibold mt-0.5">
              Stability &ge; 21 days
            </div>
            <span className="absolute top-3 right-3 text-2xl opacity-35" aria-hidden="true">🧠</span>
          </div>

          <div className="quest-card bg-card border-sky-400/50 dark:border-sky-500/35 p-4 relative overflow-hidden">
            <div className="text-[11px] font-black text-sky-600 dark:text-sky-400 uppercase tracking-wider">
              {selectedLevel} Retention
            </div>
            <div className="text-3xl font-black text-sky-600 dark:text-sky-400 mt-1 tabular-nums">
              {levelStats.retentionRate}%
            </div>
            <div className="text-[11px] text-muted-foreground font-semibold mt-0.5">
              Target: 90.0%
            </div>
            <span className="absolute top-3 right-3 text-2xl opacity-35" aria-hidden="true">🎯</span>
          </div>
        </div>

        {/* Selected Level's 2 Memory Decks (Vocabulary List + Kanji List ONLY) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {levelDecks.map((deck) => {
            const hasDue = deck.counts.due > 0;
            const masteredPct =
              deck.counts.total > 0
                ? Math.round(((deck.counts.total - deck.counts.due) / deck.counts.total) * 100)
                : 0;

            return (
              <div
                key={deck.key}
                className={`quest-card bg-card p-5 flex flex-col justify-between transition-all ${
                  hasDue ? 'border-rose-400/70 dark:border-rose-500/50' : 'border-border'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${deck.gradient} text-white font-black text-xl flex items-center justify-center shadow-xs`}
                      >
                        {deck.icon}
                      </span>
                      <div>
                        <h2 className="text-lg font-black text-foreground">{deck.title}</h2>
                        <p className="text-xs text-muted-foreground font-medium">{deck.subtitle}</p>
                      </div>
                    </div>

                    {hasDue ? (
                      <span className="px-2.5 py-1 rounded-full bg-rose-500 text-white font-black text-xs shadow-xs shrink-0">
                        {deck.counts.due} Due
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold text-xs shrink-0">
                        Up to date
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5 mb-5">
                    <div className="flex justify-between text-xs font-bold text-muted-foreground">
                      <span>Studied: {deck.counts.total}</span>
                      <span>Mastered: {deck.counts.mature}</span>
                      <span>Due: {deck.counts.due}</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${deck.gradient}`}
                        style={{ width: `${Math.max(deck.counts.total > 0 ? 10 : 0, masteredPct)}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex gap-2.5 pt-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => navigate(`/flashcards/${lvlLower}/${deck.deckType}/0?mode=srs`)}
                    className={`flex-1 btn-quest py-2.5 text-xs ${
                      hasDue ? 'btn-quest-coral' : 'btn-quest-emerald'
                    }`}
                  >
                    {hasDue ? `Review ${deck.counts.due} Due Cards →` : `Study ${deck.title} →`}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(deck.listRoute)}
                    className="btn-quest btn-quest-white px-4 py-2.5 text-xs"
                  >
                    Browse List
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* 7-Day Review Forecast (Selected Level Only) */}
        <div className="quest-card bg-card border-border p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-black text-foreground flex items-center gap-1.5">
                <span aria-hidden="true">📅</span>
                <span>{selectedLevel} 7-Day Review Forecast</span>
              </h2>
              <p className="text-[11px] text-muted-foreground font-medium">
                Upcoming scheduled FSRS reviews for JLPT {selectedLevel} only
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[11px] font-extrabold font-mono">
              {levelStats.totalCards} {selectedLevel} Cards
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
      </div>
    </div>
  );
};

export default SRSReviewHub;
