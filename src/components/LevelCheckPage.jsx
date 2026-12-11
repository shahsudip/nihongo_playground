import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { db } from '../firebaseConfig.js';
import { doc, setDoc } from 'firebase/firestore';
import { ExitConfirmModal } from './ui/ExitConfirmModal.jsx';
import SafeHtml from './ui/SafeHtml.jsx';
import { ShibaSenseiIllustration } from './ui/AdventureArtwork.jsx';
import { formatJlptRuby } from '../utils/jlptRubyParser.js';
import { formatExplanationHtml } from '../utils/formatExplanationHtml.js';
import {
  generateRandom20QuestionTest,
  evaluateLevelCheckResult,
  markQuestionsAsSeen,
  fetchShuffledKanjiVocabSamples,
} from '../utils/levelCheckEngine.js';
import {
  generateHardExamWithGemini,
  getSavedGeminiApiKey,
  saveGeminiApiKey,
} from '../utils/geminiExamGenerator.js';

const MODE_CARDS = [
  {
    id: 'N5',
    title: 'JLPT N5 / NAT 5Q',
    subtitle: '初級前半・文字語彙',
    badge: 'Beginner · Stage 1',
    icon: 'N5',
    emoji: '🌸',
    gradient: 'from-emerald-500 to-teal-600',
    border: 'border-emerald-300 dark:border-emerald-500/40',
    desc: '20 mixed Kanji & Vocabulary exam questions sourced from the N5 Kanji List, N5 Vocabulary List & JLPT/NAT 5Q.',
  },
  {
    id: 'N4',
    title: 'JLPT N4 / NAT 4Q / JFT',
    subtitle: '初級後半・生活と仕事',
    badge: 'JFT-Basic · Stage 2',
    icon: 'N4',
    emoji: '🎋',
    gradient: 'from-sky-500 to-blue-600',
    border: 'border-sky-300 dark:border-sky-500/40',
    desc: '20 mixed Kanji & Vocabulary exam questions sourced from the N4 Kanji List, N4 Vocabulary List & JFT-Basic.',
  },
  {
    id: 'N3',
    title: 'JLPT N3 / NAT 3Q',
    subtitle: '中級・文字語彙実力診断',
    badge: 'Bridge · Stage 3',
    icon: 'N3',
    emoji: '⛩️',
    gradient: 'from-amber-500 to-orange-500',
    border: 'border-amber-300 dark:border-amber-500/40',
    desc: '20 mixed Kanji & Vocabulary exam questions sourced from the N3 Kanji List, N3 Vocabulary List & NAT 3Q.',
  },
  {
    id: 'N2',
    title: 'JLPT N2 / NAT 2Q',
    subtitle: '中上級・ビジネス文字語彙',
    badge: 'Pro · Stage 4',
    icon: 'N2',
    emoji: '🏯',
    gradient: 'from-orange-500 to-rose-500',
    border: 'border-orange-300 dark:border-orange-500/40',
    desc: '20 mixed Kanji & Vocabulary exam questions sourced from the N2 Kanji List, N2 Vocabulary List & NAT 2Q.',
  },
  {
    id: 'N1',
    title: 'JLPT N1 / NAT 1Q',
    subtitle: '上級・最高峰文字語彙',
    badge: 'Master · Stage 5',
    icon: 'N1',
    emoji: '🗻',
    gradient: 'from-rose-500 to-pink-600',
    border: 'border-rose-300 dark:border-rose-500/40',
    desc: '20 mixed Kanji & Vocabulary exam questions sourced from the N1 Kanji List, N1 Vocabulary List & NAT 1Q.',
  },
];

const EXAM_SECTIONS = [
  { key: 'kanji_reading', short: '問題1 漢字読み', range: 'Q1–5', icon: '漢' },
  { key: 'kanji_writing', short: '問題2 表記', range: 'Q6–10', icon: '書' },
  { key: 'vocab_context', short: '問題3 文脈規定', range: 'Q11–15', icon: '語' },
  { key: 'vocab_usage', short: '問題4 言い換え・用法', range: 'Q16–20', icon: '用' },
];

const OPTION_CIRCLES = ['①', '②', '③', '④'];

export default function LevelCheckPage() {
  const [searchParams] = useSearchParams();
  const { currentUser } = useAuth();

  const initialLevelParam = (searchParams.get('level') || '').toUpperCase();

  const [stage, setStage] = useState('lobby'); // 'lobby' | 'loading' | 'quiz' | 'results'
  const [selectedMode, setSelectedMode] = useState(
    ['N5', 'N4', 'N3', 'N2', 'N1'].includes(initialLevelParam) ? initialLevelParam : 'N3'
  );
  const [feedbackMode, setFeedbackMode] = useState('Immediate'); // 'Immediate' | 'Exam'
  const [useAiHardMode, setUseAiHardMode] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState(() => getSavedGeminiApiKey());
  const [aiNotice, setAiNotice] = useState(null);
  const [loadingStep, setLoadingStep] = useState(0);

  useEffect(() => {
    if (stage !== 'loading') return;
    setLoadingStep(0);
    const id = setInterval(() => {
      setLoadingStep((prev) => (prev + 1) % 4);
    }, 1700);
    return () => clearInterval(id);
  }, [stage]);

  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showExitModal, setShowExitModal] = useState(false);
  const [report, setReport] = useState(null);
  const [reviewFilter, setReviewFilter] = useState('all');

  useEffect(() => {
    if (stage !== 'quiz') return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [stage]);

  const formatTime = (sec = 0) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleStartAssessment = async (modeToRun = selectedMode) => {
    setSelectedMode(modeToRun);
    setStage('loading');
    setAnswers({});
    setCurrentIndex(0);
    setElapsedSeconds(0);
    setReport(null);
    setAiNotice(null);

    try {
      let generated = null;
      if (useAiHardMode && geminiApiKey.trim()) {
        saveGeminiApiKey(geminiApiKey);
        try {
          const { kanjiSamples, vocabSamples } = await fetchShuffledKanjiVocabSamples(modeToRun);
          generated = await generateHardExamWithGemini({
            apiKey: geminiApiKey,
            level: modeToRun,
            kanjiSamples,
            vocabSamples,
          });
        } catch (aiErr) {
          console.warn('Gemini AI Hard Mode fallback:', aiErr.message);
          setAiNotice(`Gemini AI Hard Mode unavailable (${aiErr.message}). Loaded standard ${modeToRun} Kanji & Vocab exam instead.`);
        }
      }

      if (!generated) {
        generated = await generateRandom20QuestionTest(modeToRun);
      }

      markQuestionsAsSeen(generated);
      setQuestions(generated);
      setStage('quiz');
    } catch (err) {
      console.error('Failed to generate JLPT/NAT/JFT Kanji & Vocab exam check:', err);
      setStage('lobby');
    }
  };

  const currentQ = questions[currentIndex] || null;
  const userChoice = currentQ ? answers[currentQ.id] : undefined;
  const isAnswered = userChoice !== undefined;

  const handleSelectOption = useCallback(
    (choiceValue) => {
      if (!currentQ) return;
      if (feedbackMode === 'Immediate' && answers[currentQ.id] !== undefined) return;
      setAnswers((prev) => ({
        ...prev,
        [currentQ.id]: choiceValue,
      }));
    },
    [currentQ, feedbackMode, answers]
  );

  // Keyboard shortcuts 1-4 and Left/Right arrows during active quiz
  useEffect(() => {
    if (stage !== 'quiz') return;
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (['1', '2', '3', '4'].includes(e.key)) {
        handleSelectOption(Number(e.key));
      } else if (e.key === 'ArrowRight' && currentIndex < questions.length - 1) {
        setCurrentIndex((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        setCurrentIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, handleSelectOption, currentIndex, questions.length]);

  const handleFinishAssessment = async () => {
    const evalReport = evaluateLevelCheckResult(questions, answers, selectedMode, elapsedSeconds);
    setReport(evalReport);
    setReviewFilter('all');
    setStage('results');

    try {
      localStorage.setItem('user_target_level', evalReport.diagnosedLevel);
      localStorage.setItem(
        'user_last_level_check',
        JSON.stringify({ ...evalReport, timestamp: new Date().toISOString() })
      );

      const historyEntry = {
        id: `level-check-${Date.now()}`,
        quizId: `level-check-${selectedMode.toLowerCase()}`,
        title: `Kanji & Vocab Exam Check (${selectedMode === 'ALL' ? 'N5→N1' : selectedMode}) — ${evalReport.diagnosedLevel}`,
        level: evalReport.diagnosedLevel,
        score: evalReport.totalCorrect,
        total: evalReport.totalQuestions,
        percentage: evalReport.accuracyPercent,
        scaledScore: evalReport.scaledScore180,
        status: evalReport.accuracyPercent >= 75 ? 'mastered' : 'completed',
        timestamp: new Date().toISOString(),
      };

      const existingLocal = JSON.parse(localStorage.getItem('quiz_history') || '[]');
      localStorage.setItem('quiz_history', JSON.stringify([historyEntry, ...existingLocal].slice(0, 100)));

      if (currentUser?.uid) {
        await setDoc(doc(db, 'users', currentUser.uid, 'quizHistory', historyEntry.id), historyEntry);
      }
    } catch (err) {
      console.warn('Could not persist level check history:', err);
    }
  };

  const answeredCount = Object.keys(answers).length;

  // STAGE 1: LOBBY
  if (stage === 'lobby') {
    return (
      <div className="min-h-screen bg-background text-foreground pb-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* Hero Banner */}
          <div className="rounded-3xl bg-gradient-to-r from-emerald-500 via-teal-600 to-sky-600 p-6 sm:p-8 text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
              <ShibaSenseiIllustration className="w-20 h-20 sm:w-24 sm:h-24 shrink-0" mood="excited" />
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold uppercase tracking-wider">
                  <span>🏛️ JLPT · NAT-TEST · JFT-Basic Format</span>
                </div>
                <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
                  Select Your JLPT Level to Begin
                </h1>
                <p className="text-xs sm:text-sm text-white/90 max-w-2xl font-medium leading-relaxed">
                  Choose <strong>N5, N4, N3, N2, or N1</strong> to launch a 20-question mixed <strong>Kanji &amp; Vocabulary (文字・語彙)</strong> exam built directly from that level’s Kanji List &amp; Vocabulary List.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleStartAssessment(selectedMode)}
              className="shrink-0 btn-quest btn-quest-coral px-6 py-3.5 text-sm shadow-md"
            >
              <span>⚡ Start {selectedMode === 'ALL' ? 'Placement' : selectedMode} Exam</span>
              <span>→</span>
            </button>
          </div>

          {/* 4 Official Moji-Goi Sections Blueprint */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {EXAM_SECTIONS.map((sec) => (
              <div key={sec.key} className="quest-card bg-card border-border p-3.5 flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-emerald-500/15 border-2 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-black text-lg japanese-text flex items-center justify-center shrink-0">
                  {sec.icon}
                </span>
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground font-mono">
                    {sec.range}
                  </div>
                  <div className="text-xs sm:text-sm font-black text-foreground japanese-text truncate">
                    {sec.short}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Feedback Mode & Gemini AI Hard Mode Controls */}
          <div className="quest-card bg-card border-border p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-black text-foreground">Exam &amp; Difficulty Controls</div>
                <div className="text-[11px] text-muted-foreground font-medium">
                  Instant Feedback shows a full explanation immediately when you pick an answer.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {['Immediate', 'Exam'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setFeedbackMode(m)}
                    className={`btn-quest px-3.5 py-2 text-xs ${feedbackMode === m ? 'btn-quest-emerald' : 'btn-quest-white'
                      }`}
                  >
                    {m === 'Immediate' ? '⚡ Instant Explanation' : '📝 Real Exam Mode'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setUseAiHardMode((prev) => !prev)}
                  className={`btn-quest px-3.5 py-2 text-xs ${useAiHardMode ? 'btn-quest-coral' : 'btn-quest-white'
                    }`}
                >
                  <span>🔥 AI Hard Mode (Gemini)</span>
                </button>
              </div>
            </div>

            {useAiHardMode && (
              <div className="pt-3 border-t border-border/70 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <input
                  type="password"
                  value={geminiApiKey}
                  onChange={(e) => {
                    setGeminiApiKey(e.target.value);
                    saveGeminiApiKey(e.target.value);
                  }}
                  placeholder="Paste your Gemini API key (saved locally in this browser only)…"
                  className="flex-1 px-3.5 py-2 rounded-xl bg-background border-2 border-border focus:border-orange-500 focus:outline-none text-xs font-mono text-foreground"
                />
                <span className="text-[11px] font-bold text-orange-600 dark:text-orange-400 shrink-0">
                  Generates high-trap JLPT/NAT/JFT distractors + 【誤答の罠】 explanations
                </span>
              </div>
            )}
          </div>

          {/* 6 Exam Mode Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {MODE_CARDS.map((card) => {
              const isSelected = selectedMode === card.id;
              return (
                <div
                  key={card.id}
                  onClick={() => setSelectedMode(card.id)}
                  className={`quest-card quest-card-interactive bg-card ${isSelected
                    ? 'border-emerald-500 ring-2 ring-emerald-500/25'
                    : card.border
                    } p-5 flex flex-col justify-between cursor-pointer`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${card.gradient} text-white font-black text-lg flex items-center justify-center shadow-xs`}
                      >
                        {card.icon}
                      </span>
                      <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold">
                        {card.badge}
                      </span>
                    </div>
                    <h2 className="text-base font-black text-foreground">{card.title}</h2>
                    <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 japanese-text mt-0.5">
                      {card.subtitle}
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed mt-2 mb-5">
                      {card.desc}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStartAssessment(card.id);
                    }}
                    className={`w-full btn-quest py-2.5 text-xs ${isSelected ? 'btn-quest-emerald' : 'btn-quest-white'
                      }`}
                  >
                    <span>Start 20-Question Check</span>
                    <span>→</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // STAGE 2: MOTIVATING CHALLENGE LOADING SCREEN
  if (stage === 'loading') {
    const isAiActive = useAiHardMode && Boolean(geminiApiKey.trim());
    const challengeSteps = [
      `Shuffling ${selectedMode} Kanji Village & Vocab Market lists…`,
      isAiActive
        ? `Gemini AI is engineering high-trap ${selectedMode} distractors (rendaku & lookalike kanji)…`
        : `Selecting authentic ${selectedMode} JLPT / NAT / JFT exam items…`,
      `Building 問題1–問題4 sections & detailed 【解説】 explanations…`,
      `Locking in your 20-question ${selectedMode} skill challenge — get ready!`,
    ];
    const progressPct = Math.min(95, 22 + loadingStep * 24);

    return (
      <div className="min-h-[78vh] flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-lg quest-card bg-card border-emerald-400/60 dark:border-emerald-500/40 p-6 sm:p-8 text-center space-y-5 shadow-xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/15 border-2 border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-extrabold uppercase tracking-wider">
            <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-ping" />
            <span>{isAiActive ? `🔥 AI Hard Mode · JLPT ${selectedMode}` : `⛩️ JLPT ${selectedMode} Challenge`}</span>
          </div>

          <div className="flex justify-center">
            <ShibaSenseiIllustration className="w-28 h-28 animate-adventure-float" mood="excited" />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-black text-foreground leading-snug">
              Testing Your <span className="text-emerald-600 dark:text-emerald-400">{selectedMode}</span> Skills With the Most Difficult Questions!
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground font-semibold">
              Stay sharp — watch out for confusing readings, lookalike kanji, and subtle collocation traps.
            </p>
          </div>

          {/* Animated Progress Bar */}
          <div className="space-y-2 text-left">
            <div className="h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden border border-border">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400 transition-all duration-700"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400">
              <span>{challengeSteps[loadingStep]}</span>
              <span className="font-mono shrink-0 ml-2">{progressPct}%</span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 pt-1 text-[10px] font-extrabold">
            {EXAM_SECTIONS.map((sec, idx) => (
              <div
                key={sec.key}
                className={`py-1.5 px-1 rounded-xl border-2 transition-colors japanese-text ${idx <= loadingStep
                  ? 'bg-emerald-500/15 border-emerald-400 text-emerald-700 dark:text-emerald-300'
                  : 'bg-background border-border text-muted-foreground'
                  }`}
              >
                {sec.icon} {sec.range}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // STAGE 3: ACTIVE EXAM
  if (stage === 'quiz' && currentQ) {
    const activeSectionKey = currentQ.examSection || currentQ.category;
    const isCorrect = isAnswered && userChoice === currentQ.correct;

    return (
      <div className="min-h-screen bg-background text-foreground pb-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-4">
          {/* Top Exam Header */}
          {aiNotice && (
            <div className="quest-card bg-amber-50 dark:bg-amber-500/10 border-amber-400 text-amber-900 dark:text-amber-200 px-4 py-2.5 text-xs font-bold">
              ⚠️ {aiNotice}
            </div>
          )}

          <div className="quest-card bg-card border-border p-3.5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowExitModal(true)}
              className="btn-quest btn-quest-white px-3 py-1.5 text-xs"
            >
              ✕ Exit
            </button>

            <div className="flex items-center gap-2 text-xs font-extrabold">
              <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono">
                Q{currentIndex + 1} / {questions.length}
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300 font-mono tabular-nums">
                ⏱ {formatTime(elapsedSeconds)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleFinishAssessment}
              className="btn-quest btn-quest-coral px-3.5 py-1.5 text-xs"
            >
              Finish ({answeredCount}/{questions.length})
            </button>
          </div>

          {/* 4 Official Moji-Goi Section Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {EXAM_SECTIONS.map((sec) => {
              const isCurrentSec = activeSectionKey === sec.key;
              return (
                <div
                  key={sec.key}
                  className={`px-3 py-2 rounded-2xl border-2 text-xs font-extrabold flex items-center justify-between gap-1.5 transition-all ${isCurrentSec
                    ? 'bg-emerald-500 text-white border-emerald-600 border-b-4 shadow-xs'
                    : 'bg-card border-border text-muted-foreground'
                    }`}
                >
                  <span className="japanese-text truncate">{sec.short}</span>
                  <span className="font-mono text-[10px] opacity-80">{sec.range}</span>
                </div>
              );
            })}
          </div>

          {/* Authentic Exam Question Card */}
          <div className="quest-card bg-card border-slate-200 dark:border-slate-700 p-5 sm:p-7 space-y-5 shadow-sm">
            {/* Metadata & Instruction */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-xl bg-emerald-600 text-white text-xs font-black">
                    {currentQ.level}
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-foreground text-xs font-extrabold japanese-text">
                    {currentQ.typeLabel}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-muted-foreground truncate max-w-[260px]">
                  {currentQ.sourceLabel}
                </span>
              </div>

              {currentQ.instructions && (
                <div className="px-3.5 py-2.5 rounded-2xl bg-sky-50/80 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/25 text-xs sm:text-sm font-bold text-sky-900 dark:text-sky-200 japanese-text">
                  <SafeHtml html={formatJlptRuby(currentQ.instructions)} />
                </div>
              )}
            </div>

            {/* Question Stem */}
            <div className="p-5 rounded-2xl bg-slate-50/90 dark:bg-slate-900/80 border-2 border-border text-lg sm:text-2xl font-extrabold text-foreground japanese-text leading-relaxed">
              <SafeHtml html={formatJlptRuby(currentQ.stem)} />
            </div>

            {/* 4 Chunky Tactile Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentQ.options.map((opt, idx) => {
                const optionNumber = idx + 1;
                const isSelected = userChoice === optionNumber;
                const showResult = feedbackMode === 'Immediate' && isAnswered;

                let cls =
                  'bg-background border-border border-b-slate-300 dark:border-b-slate-950 text-foreground hover:border-emerald-400';

                if (showResult) {
                  if (optionNumber === currentQ.correct) {
                    cls = 'bg-emerald-500 border-emerald-600 border-b-emerald-700 text-white';
                  } else if (isSelected) {
                    cls = 'bg-rose-500 border-rose-600 border-b-rose-700 text-white';
                  } else {
                    cls = 'bg-background/60 border-border text-muted-foreground opacity-70';
                  }
                } else if (isSelected) {
                  cls = 'bg-sky-500 border-sky-600 border-b-sky-700 text-white';
                }

                return (
                  <button
                    key={optionNumber}
                    type="button"
                    onClick={() => handleSelectOption(optionNumber)}
                    className={`p-4 rounded-2xl border-2 border-b-4 text-left font-extrabold text-base sm:text-lg japanese-text flex items-center gap-3 transition-all cursor-pointer active:translate-y-[1px] ${cls}`}
                  >
                    <span className="text-lg font-black opacity-85 shrink-0">{OPTION_CIRCLES[idx]}</span>
                    <span className="flex-1 break-words">
                      <SafeHtml html={formatJlptRuby(opt)} as="span" />
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Immediate Feedback Explanation */}
            {feedbackMode === 'Immediate' && isAnswered && (
              <div
                className={`p-4 rounded-2xl border-2 space-y-1.5 text-sm ${isCorrect
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400 text-emerald-950 dark:text-emerald-100'
                  : 'bg-rose-50 dark:bg-rose-500/15 border-rose-400 text-rose-950 dark:text-rose-100'
                  }`}
              >
                <div className="font-black text-base">
                  {isCorrect ? '🎉 正解 Correct!' : `💡 正解は ${OPTION_CIRCLES[currentQ.correct - 1]} ${currentQ.options[currentQ.correct - 1]}`}
                </div>
                {currentQ.explanation && (
                  <div className="text-xs sm:text-sm leading-relaxed japanese-text opacity-95">
                    <SafeHtml html={formatExplanationHtml(currentQ.explanation)} />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Question Navigator & Prev / Next */}
          <div className="quest-card bg-card border-border p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                disabled={currentIndex === 0}
                className="btn-quest btn-quest-white px-4 py-2 text-xs disabled:opacity-40 disabled:cursor-not-allowed"
              >
                ← Prev
              </button>

              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="btn-quest btn-quest-emerald px-5 py-2 text-xs"
                >
                  Next Question →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishAssessment}
                  className="btn-quest btn-quest-coral px-5 py-2 text-xs"
                >
                  Submit &amp; See Diagnosis →
                </button>
              )}
            </div>

            {/* 1..20 Quick Jump Strip */}
            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border/60 justify-center">
              {questions.map((q, idx) => {
                const ans = answers[q.id];
                const isCurr = idx === currentIndex;
                let pillCls = 'bg-background border-border text-muted-foreground';
                if (isCurr) {
                  pillCls = 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white';
                } else if (ans !== undefined) {
                  if (feedbackMode === 'Immediate') {
                    pillCls =
                      ans === q.correct
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-300';
                  } else {
                    pillCls = 'bg-sky-500/20 border-sky-500 text-sky-700 dark:text-sky-300';
                  }
                }
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`w-8 h-8 rounded-xl border-2 text-xs font-black font-mono cursor-pointer transition-colors ${pillCls}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <ExitConfirmModal
          isOpen={showExitModal}
          onClose={() => setShowExitModal(false)}
          onConfirm={() => {
            setShowExitModal(false);
            setStage('lobby');
          }}
        />
      </div>
    );
  }

  // STAGE 4: RESULTS DIAGNOSTIC REPORT
  if (stage === 'results' && report) {
    const filteredReview = questions.filter((q) => {
      const ok = answers[q.id] === q.correct;
      if (reviewFilter === 'wrong') return !ok;
      if (reviewFilter === 'correct') return ok;
      return true;
    });

    return (
      <div className="min-h-screen bg-background text-foreground pb-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* Result Hero Card */}
          <div className="rounded-3xl bg-gradient-to-br from-emerald-500 via-teal-600 to-sky-600 p-6 sm:p-8 text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
              <div className="w-24 h-24 rounded-full bg-white/15 border-4 border-white flex flex-col items-center justify-center shrink-0">
                <span className="text-3xl font-black font-mono">{report.accuracyPercent}%</span>
                <span className="text-[10px] font-extrabold uppercase tracking-wider">Accuracy</span>
              </div>
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-white/20 text-xs font-extrabold">
                  <span>Diagnosed Level: {report.diagnosedLevel}</span>
                  <span>·</span>
                  <span className="font-mono">{formatTime(report.elapsedSeconds)}</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black">{report.readinessTitle}</h1>
                <p className="text-xs sm:text-sm text-white/90 max-w-xl font-medium">
                  {report.readinessDesc}
                </p>
              </div>
            </div>

            <ShibaSenseiIllustration className="w-20 h-20 shrink-0" mood="excited" />
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-center sm:justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleStartAssessment(selectedMode)}
                className="btn-quest btn-quest-emerald px-5 py-2.5 text-xs"
              >
                🔄 Take Fresh 20-Q Exam
              </button>
              <button
                type="button"
                onClick={() => setStage('lobby')}
                className="btn-quest btn-quest-white px-4 py-2.5 text-xs"
              >
                Switch Level
              </button>
            </div>
            <Link
              to={`/levels/${report.diagnosedLevel.toLowerCase()}`}
              className="btn-quest btn-quest-coral px-5 py-2.5 text-xs"
            >
              Go to {report.diagnosedLevel} Adventure Island →
            </Link>
          </div>

          {/* 4-Section Kanji & Vocab Skill Breakdown */}
          <div className="quest-card bg-card border-border p-5 space-y-4">
            <h2 className="text-base font-black text-foreground">
              文字・語彙 Section Breakdown (4 Official Exam Parts)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {report.categoryBreakdown.map((cat) => (
                <div key={cat.id} className="p-4 rounded-2xl bg-background border-2 border-border space-y-2">
                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <span className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center japanese-text">
                        {cat.icon}
                      </span>
                      <span className="japanese-text">{cat.label}</span>
                    </span>
                    <span className="font-mono text-emerald-600 dark:text-emerald-400">
                      {cat.correct}/{cat.total} ({cat.percent}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${cat.percent >= 80
                        ? 'bg-emerald-500'
                        : cat.percent >= 50
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                        }`}
                      style={{ width: `${cat.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Answer Review Section */}
          <div className="quest-card bg-card border-border p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-black text-foreground">Detailed Answer Review</h2>
              <div className="flex gap-1.5">
                {[
                  ['all', `All (${questions.length})`],
                  ['wrong', `Wrong (${questions.length - report.totalCorrect})`],
                  ['correct', `Correct (${report.totalCorrect})`],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setReviewFilter(key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 cursor-pointer ${reviewFilter === key
                      ? 'bg-emerald-500 text-white border-emerald-600'
                      : 'bg-background border-border text-muted-foreground'
                      }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {filteredReview.map((q) => {
                const userAns = answers[q.id];
                const ok = userAns === q.correct;
                return (
                  <div
                    key={q.id}
                    className={`p-4 rounded-2xl border-2 space-y-2 ${ok
                      ? 'bg-emerald-50/40 dark:bg-emerald-500/5 border-emerald-300/70 dark:border-emerald-500/30'
                      : 'bg-rose-50/50 dark:bg-rose-500/5 border-rose-300/80 dark:border-rose-500/30'
                      }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                      <div className="flex items-center gap-2">
                        <span className="font-mono">Q{q.questionNumber}</span>
                        <span className="px-2 py-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800">{q.level}</span>
                        <span className="japanese-text text-muted-foreground">{q.typeLabel}</span>
                      </div>
                      <span className={ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                        {ok ? '✓ Correct' : '✕ Wrong'}
                      </span>
                    </div>

                    <div className="text-sm sm:text-base font-extrabold japanese-text text-foreground">
                      <SafeHtml html={formatJlptRuby(q.stem)} />
                    </div>

                    <div className="flex flex-wrap gap-3 text-xs font-bold">
                      <span className="text-emerald-700 dark:text-emerald-400">
                        Correct: {OPTION_CIRCLES[q.correct - 1]} {q.options[q.correct - 1]}
                      </span>
                      {!ok && (
                        <span className="text-rose-600 dark:text-rose-400">
                          Your answer: {userAns ? `${OPTION_CIRCLES[userAns - 1]} ${q.options[userAns - 1]}` : 'Skipped'}
                        </span>
                      )}
                    </div>

                    {q.explanation && (
                      <div className="text-xs text-muted-foreground japanese-text pt-1.5 border-t border-border/60">
                        <SafeHtml html={formatExplanationHtml(q.explanation)} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
