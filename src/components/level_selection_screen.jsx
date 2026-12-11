// src/components/level_selection_screen.jsx

import React from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { ShibaSenseiIllustration } from './ui/AdventureArtwork.jsx';
import JapaneseAdventureMap from './ui/JapaneseAdventureMap.jsx';

const levelMeta = {
  n5: {
    title: 'N5',
    islandName: 'Sakura Village',
    subtitle: 'Beginner',
    emoji: '🌸',
    desc: 'Basic Kanji, Hiragana, Katakana & essential grammar for daily life.',
    badge: 'Stage 1 · Intro',
    border: 'border-emerald-300 dark:border-emerald-500/40',
    badgeCls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
    bannerBg: 'from-emerald-500 to-teal-500',
    btnCls: 'btn-quest-emerald',
  },
  n4: {
    title: 'N4',
    islandName: 'Bamboo Valley',
    subtitle: 'Elementary',
    emoji: '🎋',
    desc: 'Everyday Japanese, basic conversations, and standard grammar patterns.',
    badge: 'Stage 2 · Basic',
    border: 'border-sky-300 dark:border-sky-500/40',
    badgeCls: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
    bannerBg: 'from-sky-500 to-cyan-500',
    btnCls: 'btn-quest-sky',
  },
  n3: {
    title: 'N3',
    islandName: 'Kyoto Bridge',
    subtitle: 'Intermediate',
    emoji: '⛩️',
    desc: 'Bridge to fluency. Moderate speed dialogues, reading comprehension, and natural expressions.',
    badge: 'Stage 3 · Bridge',
    border: 'border-amber-300 dark:border-amber-500/40',
    badgeCls: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300',
    bannerBg: 'from-amber-500 to-orange-500',
    btnCls: 'btn-quest-coral',
  },
  n2: {
    title: 'N2',
    islandName: 'Tokyo Citadel',
    subtitle: 'Upper-Intermediate',
    emoji: '🏯',
    desc: 'Business and academic Japanese, nuanced grammar, and news articles.',
    badge: 'Stage 4 · Pro',
    border: 'border-orange-300 dark:border-orange-500/40',
    badgeCls: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300',
    bannerBg: 'from-orange-500 to-rose-500',
    btnCls: 'btn-quest-coral',
  },
  n1: {
    title: 'N1',
    islandName: 'Mt. Fuji Summit',
    subtitle: 'Advanced',
    emoji: '🗻',
    desc: 'Mastery of complex texts, editorial writings, and sophisticated expressions.',
    badge: 'Stage 5 · Master',
    border: 'border-rose-300 dark:border-rose-500/40',
    badgeCls: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
    bannerBg: 'from-rose-500 to-pink-600',
    btnCls: 'btn-quest-coral',
  },
};

const categories = [
  {
    id: 'kanji-list',
    zone: 'Zone 1 · Kanji Village',
    title: 'Kanji List',
    japaneseTitle: '漢字リスト',
    kanjiChar: '漢',
    desc: 'Master Kanji characters, stroke orders, Onyomi, Kunyomi, and common compound words.',
    medallion: 'bg-emerald-500 border-emerald-700 text-white',
    ring: 'hover:border-emerald-400',
    tagCls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  {
    id: 'vocabulary-list',
    zone: 'Zone 2 · Vocab Market',
    title: 'Vocabulary List',
    japaneseTitle: '語彙リスト',
    kanjiChar: '語',
    desc: 'Expand your vocabulary with high-frequency JLPT word banks, definitions, and audio.',
    medallion: 'bg-sky-500 border-sky-700 text-white',
    ring: 'hover:border-sky-400',
    tagCls: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
  },
  {
    id: 'grammar-list',
    zone: 'Zone 3 · Grammar Bridge',
    title: 'Grammar List',
    japaneseTitle: '文法リスト',
    kanjiChar: '文',
    desc: 'Study sentence structures, formation rules, connection points, and example sentences.',
    medallion: 'bg-violet-500 border-violet-700 text-white',
    ring: 'hover:border-violet-400',
    tagCls: 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300',
  },
  {
    id: 'practice-tests',
    zone: 'Zone 4 · Practice Arena',
    title: 'Practice Tests',
    japaneseTitle: '模擬試験リスト',
    kanjiChar: '試',
    desc: 'Full JLPT mock exams with Vocabulary, Grammar, Reading passages, and Listening audio.',
    badge: '5 Full Tests',
    medallion: 'bg-amber-500 border-amber-700 text-white',
    ring: 'hover:border-amber-400',
    tagCls: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300',
  },
  {
    id: 'past-questions',
    zone: 'Zone 5 · Past Exam Shrine',
    title: 'Past Exam Papers',
    japaneseTitle: '過去問テスト',
    kanjiChar: '歴',
    desc: 'Official real exam sessions organized by year (all 30 N3 sessions from 2010–2025) with authentic 180-pt scaled scoring.',
    badge: 'Real Exams',
    medallion: 'bg-orange-500 border-orange-700 text-white',
    ring: 'hover:border-orange-400',
    tagCls: 'bg-orange-100 text-orange-900 dark:bg-orange-500/20 dark:text-orange-300',
  },
  {
    id: 'dethitiengnhat',
    zone: 'Boss Stage · Mock Castle',
    title: 'Dethitiengnhat N3 Mock Tests',
    japaneseTitle: '実戦模試 (18回)',
    kanjiChar: '模',
    desc: '18 complete N3 mock tests (#1–#11 & #26–#32) in a clean Hallmark exam sheet. Official 2010–2025 exams are in Past Exam Papers.',
    badge: '18 Mock Sets',
    onlyLevel: 'n3',
    medallion: 'bg-rose-500 border-rose-700 text-white',
    ring: 'hover:border-rose-400',
    tagCls: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
  },
];

const LevelSelectionPage = () => {
  const { level } = useParams();
  const navigate = useNavigate();

  const levels = ['n5', 'n4', 'n3', 'n2', 'n1'];
  const currentLvlLower = level ? level.toLowerCase() : '';
  const currentLvlUpper = level ? level.toUpperCase() : '';
  const currentLvlInfo = level ? levelMeta[currentLvlLower] : null;

  // View 2: Winding Japanese Adventure Map + Daily Quests Panel
  const renderCategorySelection = () => {
    const visibleCategories = categories.filter(
      (cat) => !cat.onlyLevel || cat.onlyLevel === currentLvlLower
    );

    return (
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 animate-fade-in">
        {/* Top Navigation & Quick Level Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <button
            type="button"
            onClick={() => navigate('/levels')}
            className="btn-quest btn-quest-white px-3.5 py-2 text-xs"
          >
            <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
            <span>All Islands</span>
          </button>

          <Link
            to={`/check-level?level=${currentLvlUpper}`}
            className="btn-quest btn-quest-coral px-4 py-2 text-xs"
          >
            <span aria-hidden="true">⚡</span>
            <span>Check {currentLvlUpper} Level (20 Qs)</span>
          </Link>
        </div>

        {/* Island Hero Banner */}
        <div
          className={`rounded-3xl bg-gradient-to-r ${
            currentLvlInfo?.bannerBg || 'from-emerald-500 to-teal-500'
          } p-5 sm:p-6 text-white shadow-md mb-6 flex flex-col sm:flex-row items-center justify-between gap-4`}
        >
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/20 backdrop-blur-sm border-2 border-white/30 flex items-center justify-center text-3xl sm:text-4xl shrink-0">
              <span aria-hidden="true">{currentLvlInfo?.emoji || '⛩️'}</span>
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold uppercase tracking-wider mb-1">
                <span>JLPT {currentLvlUpper} Adventure Map</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                {currentLvlUpper} — {currentLvlInfo?.islandName || 'Study Island'}
              </h1>
              <p className="text-xs sm:text-sm text-white/90 mt-0.5 max-w-xl font-medium">
                {currentLvlInfo?.desc || 'Follow the winding trail to master every JLPT skill.'}
              </p>
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-2 bg-black/15 px-3.5 py-2 rounded-2xl border border-white/20 text-xs font-extrabold">
            <span>{visibleCategories.length} Quest Zones</span>
          </div>
        </div>

        {/* 2-Column Layout: Left Illustrated 2D Japanese Adventure Map + Right Daily Quests & Shiba Sensei */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Illustrated 2D Japanese Island Adventure Map */}
          <div className="lg:col-span-8">
            <JapaneseAdventureMap level={level} categories={visibleCategories} />
          </div>

          {/* Right: Sticky Daily Quests & Waving Shiba Sensei Card (matching mockup) */}
          <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
            <div className="quest-card bg-[#FFFDF8] dark:bg-slate-900 border-sky-300 dark:border-slate-700 border-b-sky-400 dark:border-b-slate-950 p-5 space-y-4 shadow-md">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span aria-hidden="true">📋</span>
                  <span>Daily Quests</span>
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold">
                  3 Active
                </span>
              </div>

              <div className="space-y-3">
                <Link
                  to="/srs-review"
                  className="block p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border-2 border-emerald-300 dark:border-emerald-500/30 hover:border-emerald-500 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-900 dark:text-white">
                    <span>Review SRS Cards</span>
                    <span className="text-emerald-700 dark:text-emerald-300">Go →</span>
                  </div>
                  <div className="h-3 bg-emerald-200/70 dark:bg-slate-800 rounded-full mt-2 overflow-hidden">
                    <div className="w-3/4 h-full bg-emerald-500 rounded-full" />
                  </div>
                </Link>

                <Link
                  to={`/levels/${level}/kanji-list`}
                  className="block p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border-2 border-amber-300 dark:border-amber-500/30 hover:border-amber-500 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-900 dark:text-white">
                    <span>Master 10 {currentLvlUpper} Kanji</span>
                    <span className="text-amber-700 dark:text-amber-300">Go →</span>
                  </div>
                  <div className="h-3 bg-amber-200/70 dark:bg-slate-800 rounded-full mt-2 overflow-hidden">
                    <div className="w-2/3 h-full bg-amber-400 rounded-full" />
                  </div>
                </Link>

                <Link
                  to={`/check-level?level=${currentLvlUpper}`}
                  className="block p-3.5 rounded-2xl bg-orange-50 dark:bg-orange-500/10 border-2 border-orange-300 dark:border-orange-500/30 hover:border-orange-500 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-900 dark:text-white">
                    <span>Finish {currentLvlUpper} Kanji &amp; Vocab Check</span>
                    <span className="text-orange-700 dark:text-orange-300">Start →</span>
                  </div>
                  <div className="h-3 bg-orange-200/70 dark:bg-slate-800 rounded-full mt-2 overflow-hidden">
                    <div className="w-1/4 h-full bg-orange-400 rounded-full" />
                  </div>
                </Link>
              </div>

              {/* Waving Shiba Sensei with Speech Bubble */}
              <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-end justify-center gap-3">
                <ShibaSenseiIllustration className="w-20 h-20 shrink-0" mood="excited" />
                <div className="mb-3 px-3.5 py-2 rounded-2xl rounded-bl-none bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 shadow-xs text-xs font-black text-slate-800 dark:text-white">
                  You got this! ⛩️
                </div>
              </div>
            </div>

            {/* Side Quests Shortcuts */}
            <div className="quest-card bg-card border-border p-4 space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
                Side Quests
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to={`/levels/${level}/conversations`}
                  className="btn-quest btn-quest-white py-2.5 px-3 text-xs"
                >
                  <span>💬</span>
                  <span>Dialogues</span>
                </Link>
                <Link
                  to="/books"
                  className="btn-quest btn-quest-white py-2.5 px-3 text-xs"
                >
                  <span>📖</span>
                  <span>Books</span>
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  };

  // View 1: Select JLPT Island (N5, N4, N3, N2, N1)
  const renderLevelSelection = () => (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-10 animate-fade-in">
      <div className="text-center mb-6">
        <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-500/15 border-2 border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold mb-2">
          <span aria-hidden="true">🗺️</span>
          <span>JLPT World Map</span>
        </div>
        <h1 className="text-3xl md:text-5xl font-black text-slate-900 dark:text-white tracking-tight">
          Choose Your JLPT Island
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 max-w-lg mx-auto font-medium">
          Pick an island to explore its winding Kanji, Vocabulary, Grammar, and Past Exam quest map.
        </p>
      </div>

      {/* Adaptive Level Check Quest Banner */}
      <div className="mb-7 quest-card bg-gradient-to-r from-sky-50 via-white to-emerald-50 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/40 border-emerald-400/50 p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
          <ShibaSenseiIllustration className="w-16 h-16 shrink-0" mood="excited" />
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 text-xs font-extrabold mb-1">
              <span>🏛️ JLPT · NAT · JFT Exam Format</span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
              Kanji &amp; Vocabulary Level Check (文字・語彙診断)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5 max-w-xl font-medium">
              20 authentic exam-style Kanji &amp; Vocabulary questions structured into 問題1 (Kanji Reading), 問題2 (Orthography), 問題3 (Context), and 問題4 (Paraphrase &amp; Usage).
            </p>
          </div>
        </div>
        <Link
          to="/check-level"
          className="shrink-0 btn-quest btn-quest-coral px-5 py-3 text-xs sm:text-sm"
        >
          <span>Start Level Check</span>
          <span>→</span>
        </Link>
      </div>

      {/* 5 Colorful Island World Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {levels.map((lvl) => {
          const info = levelMeta[lvl];
          return (
            <Link key={lvl} to={`/levels/${lvl}`} className="block group">
              <div
                className={`h-full quest-card quest-card-interactive bg-white dark:bg-[#161b22] ${info.border} p-5 flex flex-col justify-between shadow-sm`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3">
                      <span className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-2xl">
                        <span aria-hidden="true">{info.emoji}</span>
                      </span>
                      <div>
                        <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white font-mono leading-none">
                          {info.title}
                        </span>
                        <div className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                          {info.islandName}
                        </div>
                      </div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold ${info.badgeCls}`}>
                      {info.badge}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium mb-5">
                    {info.desc}
                  </p>
                </div>

                <div className={`w-full btn-quest ${info.btnCls} py-2.5 text-xs`}>
                  <span>Enter {info.title} Island</span>
                  <span className="transform group-hover:translate-x-1 transition-transform">→</span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-transparent text-foreground">
      {level ? renderCategorySelection() : renderLevelSelection()}
    </div>
  );
};

export default LevelSelectionPage;
