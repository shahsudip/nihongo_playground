import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getPastExamsIndex, getPastExamHistory } from '../utils/jlpt_past_exams_service.js';
import LoadingSpinner from '../utils/loading_spinner.jsx';
import { ShibaSenseiIllustration } from './ui/AdventureArtwork.jsx';

const LEVEL_META = {
  n5: { title: 'N5', name: 'Beginner', badge: 'Introductory', color: 'emerald' },
  n4: { title: 'N4', name: 'Elementary', badge: 'Basic', color: 'teal' },
  n3: { title: 'N3', name: 'Intermediate', badge: 'Bridge', color: 'sky' },
  n2: { title: 'N2', name: 'Upper-Intermediate', badge: 'Professional', color: 'indigo' },
  n1: { title: 'N1', name: 'Advanced', badge: 'Mastery', color: 'purple' },
};

const SECTION_ICONS = {
  vocab: '📖',
  grammar_reading: '📜',
  vocab_grammar_reading: '📚',
  listening: '🎧',
};

const JlptPastQuestionsListPage = () => {
  const { level } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const [exams, setExams] = useState([]);
  const [history, setHistory] = useState({});
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState('ALL');

  const lvlKey = (level || 'n3').toLowerCase();
  const lvlUpper = lvlKey.toUpperCase();

  useEffect(() => {
    let isMounted = true;
    const loadData = async () => {
      setLoading(true);
      try {
        const [indexData, userHistory] = await Promise.all([
          getPastExamsIndex(lvlUpper),
          getPastExamHistory(currentUser),
        ]);
        if (isMounted) {
          setExams(indexData?.exams || []);
          setHistory(userHistory || {});
        }
      } catch (err) {
        console.error('Failed to load past exams index:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    loadData();
    return () => { isMounted = false; };
  }, [lvlUpper, currentUser]);

  // Extract distinct years for filtering (e.g. [2024, 2023, 2022, 2021, 2020, 2019, 2018])
  const availableYears = useMemo(() => {
    const set = new Set();
    exams.forEach(e => {
      if (e.year) set.add(e.year);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [exams]);

  // Filtered exams based on selectedYear
  const filteredExams = useMemo(() => {
    if (selectedYear === 'ALL') return exams;
    return exams.filter(e => e.year === Number(selectedYear));
  }, [exams, selectedYear]);

  // Overall statistics from user attempt history
  const stats = useMemo(() => {
    let completedCount = 0;
    let passedCount = 0;
    let totalScaledScoreSum = 0;

    exams.forEach(exam => {
      const qid = `jlpt-past-${exam.id}`;
      const rec = history[qid];
      if (rec) {
        completedCount++;
        if (rec.isPassed) passedCount++;
        if (typeof rec.totalScaledScore === 'number') {
          totalScaledScoreSum += rec.totalScaledScore;
        }
      }
    });

    const avgScore = completedCount > 0 ? Math.round(totalScaledScoreSum / completedCount) : 0;
    return { completedCount, passedCount, avgScore };
  }, [exams, history]);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center">
        <LoadingSpinner />
        <p className="mt-4 text-sm text-gray-500 dark:text-gray-400 font-medium">
          Loading Official JLPT {lvlUpper} Past Exams...
        </p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-fade-in">
      {/* Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate(`/levels/${lvlKey}`)}
          className="btn-quest btn-quest-white px-3.5 py-2 text-xs"
        >
          <span>←</span>
          <span>Back to {lvlUpper} Island</span>
        </button>

        <Link
          to={`/check-level?level=${lvlUpper}`}
          className="btn-quest btn-quest-emerald px-4 py-2 text-xs"
        >
          <span>⚡ {lvlUpper} Kanji &amp; Vocab Check</span>
        </Link>
      </div>

      {/* Gamified Past Exam Shrine Hero Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-orange-500 via-rose-500 to-red-600 p-6 sm:p-7 text-white shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
          <div className="w-16 h-16 rounded-2xl bg-white/20 border-2 border-white/30 flex items-center justify-center text-3xl shrink-0">
            <span aria-hidden="true">🏛️</span>
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold uppercase tracking-wider mb-1">
              <span>Zone 5 · Past Exam Shrine · {exams.length} Official Sessions</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
              JLPT {lvlUpper} Past Exams (過去問)
            </h1>
            <p className="text-xs sm:text-sm text-white/90 mt-1 max-w-2xl font-medium">
              Authentic 180-point scaled scoring: <strong>95 / 180 to pass</strong> with <strong>≥ 19 pts</strong> minimum per section.
            </p>
          </div>
        </div>

        {/* Stats Pill + Shiba */}
        <div className="flex items-center justify-center gap-3">
          <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-black/20 border border-white/20 backdrop-blur-sm">
            <div className="text-center px-1.5">
              <span className="block text-xl font-black font-mono">
                {stats.completedCount}/{exams.length}
              </span>
              <span className="text-[10px] font-extrabold uppercase opacity-80">Done</span>
            </div>
            <div className="w-px h-7 bg-white/20" />
            <div className="text-center px-1.5">
              <span className="block text-xl font-black font-mono text-emerald-200">
                {stats.passedCount}
              </span>
              <span className="text-[10px] font-extrabold uppercase opacity-80">Passed</span>
            </div>
            {stats.completedCount > 0 && (
              <>
                <div className="w-px h-7 bg-white/20" />
                <div className="text-center px-1.5">
                  <span className="block text-xl font-black font-mono text-amber-200">
                    {stats.avgScore}
                  </span>
                  <span className="text-[10px] font-extrabold uppercase opacity-80">Avg /180</span>
                </div>
              </>
            )}
          </div>
          <ShibaSenseiIllustration className="hidden xl:block w-16 h-16 shrink-0" mood="happy" />
        </div>
      </div>

      {/* Chunky Year Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <button
          type="button"
          onClick={() => setSelectedYear('ALL')}
          className={`btn-quest px-3.5 py-1.5 text-xs shrink-0 ${
            selectedYear === 'ALL' ? 'btn-quest-coral' : 'btn-quest-white'
          }`}
        >
          All Years ({exams.length})
        </button>
        {availableYears.map(year => {
          const count = exams.filter(e => e.year === year).length;
          const isSelected = selectedYear === year.toString();
          return (
            <button
              key={year}
              type="button"
              onClick={() => setSelectedYear(year.toString())}
              className={`btn-quest px-3.5 py-1.5 text-xs shrink-0 ${
                isSelected ? 'btn-quest-coral' : 'btn-quest-white'
              }`}
            >
              {year}年 ({count})
            </button>
          );
        })}
      </div>

      {/* Grid of Gamified Past Exam Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 stagger-children">
        {filteredExams.map((exam) => {
          const testIdentifier = exam.testId || exam.id;
          const qid = `jlpt-past-${testIdentifier}`;
          const attempt = history[qid];
          const hasAttempt = Boolean(attempt);
          const isPassed = attempt?.isPassed;
          const totalScaled = attempt?.totalScaledScore;
          const maxScaled = attempt?.maxScore || 180;

          return (
            <div
              key={testIdentifier}
              className={`quest-card quest-card-interactive bg-card ${
                isPassed
                  ? 'border-emerald-400 dark:border-emerald-500/50'
                  : 'border-slate-200 dark:border-slate-700 hover:border-orange-400'
              } p-5 flex flex-col justify-between shadow-xs`}
            >
              <div>
                {/* Header: Session Name & Pass Stamp */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-11 h-11 rounded-2xl flex items-center justify-center text-lg bg-orange-500/15 text-orange-600 dark:text-orange-400 border-2 border-orange-500/30 shrink-0">
                      📅
                    </span>
                    <div>
                      <span className="text-[11px] font-extrabold text-muted-foreground uppercase tracking-wider block">
                        {exam.shortName?.startsWith('DTTN') ? `${exam.year}年 • Mock Set #${exam.month}` : `${exam.year}年 • ${exam.month === 12 ? 'December' : 'July'}`}
                      </span>
                      <h2 className="text-lg font-black text-foreground japanese-text">
                        {exam.sessionName || `${exam.year}年${exam.month}月`}
                      </h2>
                    </div>
                  </div>

                  {hasAttempt && (
                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-xl text-[11px] font-black uppercase font-mono border-2 ${
                          isPassed
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-400'
                        }`}
                      >
                        {isPassed ? '合格 PASS' : 'RETRY'}
                      </span>
                      {typeof totalScaled === 'number' && (
                        <span className="block text-[11px] font-mono font-extrabold text-muted-foreground mt-0.5">
                          {totalScaled}/{maxScaled} 点
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Metadata Chips */}
                <div className="flex flex-wrap gap-1.5 mb-4">
                  <span className="px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-slate-100 dark:bg-slate-800 text-foreground">
                    ⏱️ {exam.totalMinutes || 140}m
                  </span>
                  <span className="px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-slate-100 dark:bg-slate-800 text-foreground">
                    📝 {exam.totalQuestions} Qs
                  </span>
                  <span className="px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-slate-100 dark:bg-slate-800 text-foreground">
                    🎯 180 Pts
                  </span>
                </div>

                {/* Sections list */}
                <div className="space-y-1.5 mb-5">
                  {exam.sections?.map((sec) => {
                    const icon = SECTION_ICONS[sec.id] || '📋';
                    return (
                      <Link
                        key={sec.id}
                        to={`/levels/${lvlKey}/past-questions/${testIdentifier}/${sec.id}`}
                        className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold text-foreground bg-background hover:bg-orange-500/10 border border-border hover:border-orange-400/60 transition-colors group"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span>{icon}</span>
                          <span className="truncate japanese-text">{sec.title}</span>
                        </span>
                        <span className="text-[11px] font-mono text-muted-foreground group-hover:text-orange-600 dark:group-hover:text-orange-400 shrink-0">
                          {sec.questionCount}問 →
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>

              {/* Chunky 3D Main Action Button */}
              <button
                type="button"
                onClick={() => navigate(`/levels/${lvlKey}/past-questions/${testIdentifier}`)}
                className={`w-full btn-quest py-2.5 px-4 text-xs ${
                  isPassed ? 'btn-quest-emerald' : 'btn-quest-coral'
                }`}
              >
                <span>{hasAttempt ? '🔄 Retake Full Exam' : '🚀 Take Full Exam (本番模試)'}</span>
                <span>→</span>
              </button>
            </div>
          );
        })}
      </div>

      {filteredExams.length === 0 && (
        <div className="quest-card text-center py-14 bg-card border-border">
          <div className="text-4xl mb-3">📁</div>
          <h3 className="text-lg font-black text-foreground mb-1">
            No past exams found for year {selectedYear}.
          </h3>
          <p className="text-xs text-muted-foreground mb-4">
            Try selecting &ldquo;All Years&rdquo; to view all available exam sessions.
          </p>
          <button
            type="button"
            onClick={() => setSelectedYear('ALL')}
            className="btn-quest btn-quest-coral px-5 py-2 text-xs"
          >
            Show All Years
          </button>
        </div>
      )}
    </div>
  );
};

export default JlptPastQuestionsListPage;
