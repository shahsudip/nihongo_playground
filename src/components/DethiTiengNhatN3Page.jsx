import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  getDethiN3Index,
  getDethiN3Test,
  getDethiN3History,
  saveDethiN3Record,
} from '../utils/dethitiengnhat_n3_service.js';
import LoadingSpinner from '../utils/loading_spinner.jsx';
import { ResetConfirmModal } from './ui/ResetConfirmModal.jsx';
import { SafeHtml } from './ui/SafeHtml.jsx';
import '../assets/dethitiengnhat_hallmark.css';

const PART_CATEGORIES = [
  {
    partId: 1,
    key: 'vocab',
    categoryTitle: 'Letters and Vocabulary (文字語彙)',
    cellPrefix: 'Letters and Vocabulary Test N3',
    shortLabel: 'Part 1: 文字・語彙',
  },
  {
    partId: 3,
    key: 'grammar_reading',
    categoryTitle: 'Grammar (文法), Reading Comprehension (読解)',
    cellPrefix: 'Grammar & Reading Test N3',
    shortLabel: 'Part 3: 文法・読解',
  },
  {
    partId: 4,
    key: 'listening',
    categoryTitle: 'Listening (聴解)',
    cellPrefix: 'Listening (聴解) Test N3',
    shortLabel: 'Part 4: 聴解',
  },
];

function formatTestLabel(testItem) {
  const code = String(testItem?.testNumber || '');
  if (/^20\d{4}$/.test(code)) {
    const y = code.slice(0, 4);
    const m = code.slice(4, 6);
    return `${y}/${m} Official Exam (${y}年${Number(m)}月)`;
  }
  return `Test Number ${code}`;
}

function speakJapanese(text) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const cleanText = String(text || '')
    .replace(/<[^>]+>/g, '')
    .replace(/^\d+[.)]\s*/, '')
    .trim();
  if (!cleanText) return;
  const utter = new SpeechSynthesisUtterance(cleanText);
  utter.lang = 'ja-JP';
  utter.rate = 0.95;
  window.speechSynthesis.speak(utter);
}

function cleanPlainText(text) {
  return String(text || '')
    .replace(/<rt[^>]*>[\s\S]*?<\/rt>/gi, '')
    .replace(/<rp[^>]*>[\s\S]*?<\/rp>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;\/?(?:u|b|i|br|strong|em|ruby|rt|span|div|p)\b[^&]*&gt;/gi, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .trim();
}

/**
 * Extract pre-enriched English sentence translation from block / questionObj / explanation if available
 */
function extractPrecomputedEnglish(block, questionObj) {
  if (block?.englishSentence) return cleanPlainText(block.englishSentence);
  if (questionObj?.englishSentence) return cleanPlainText(questionObj.englishSentence);

  const html = String(block?.explanationHtml || '');
  const htmlMatch = html.match(/【(?:文脈・和訳|意味\s*\/\s*和訳|英文訳|英訳|English)】<\/strong>:\s*([^<]+)/i);
  if (htmlMatch && htmlMatch[1]) {
    return cleanPlainText(htmlMatch[1]);
  }
  const md = String(questionObj?.explanation || block?.explanation || '');
  const mdMatch = md.match(/(?:-\s*\*\*English\*\*:\s*|\*\*(?:Context|Context\s*\/\s*English|English)\*\*:\s*)([^\n]+)/i);
  if (mdMatch && mdMatch[1]) {
    return cleanPlainText(mdMatch[1]);
  }
  return '';
}

/**
 * Build a clean full Japanese sentence with the correct option filled in for blank/kanji questions.
 * Handles:
 * - Mondai 2 (Kanji writing): replaces underlined hiragana with the correct Kanji option.
 * - Mondai 3 & Grammar (Contextual blanks): fills blanks ( ) / （　） / ___ with the correct option.
 * - Mondai 5 (Usage): translates the full sentence option instead of single-word stem.
 */
function buildCompleteJapaneseSentence(block) {
  let rawStem = String(block?.questionText || block?.questionHtml || '')
    .replace(/<[^>]+>/g, '')
    .replace(/^\d+[.)]\s*/, '')
    .trim();
  const correctOpt = cleanPlainText(
    block?.cleanOptions?.[block?.correctOption?.index ?? 0] ||
    block?.correctOption?.text ||
    ''
  )
    .replace(/^\d+[.)]\s*/, '')
    .trim();

  // If stem is just a single word (e.g. Usage Mondai 5 where options are full sentences), translate the correct option sentence
  if (rawStem.length <= 12 && correctOpt.length > 12) {
    return correctOpt;
  }

  // If question has underlined hiragana (e.g. Mondai 2 Kanji Writing where hiragana needs to be replaced by correct Kanji option)
  const uMatch = String(block?.questionHtml || '').match(/<u>([^<]+)<\/u>/);
  const cleanUnderlined = String(block?.underlinedText || (uMatch ? uMatch[1] : ''))
    .replace(/<[^>]+>/g, '')
    .trim();
  const isKana = /^[\u3040-\u309F\u30A0-\u30FF\s]+$/.test(cleanUnderlined);
  const hasKanji = /[\u4E00-\u9FAF]/.test(correctOpt);
  if (cleanUnderlined && isKana && hasKanji && rawStem.includes(cleanUnderlined)) {
    rawStem = rawStem.replace(cleanUnderlined, correctOpt);
  }

  // If stem has a blank ( ) or （　） or ___ or ＿＿, fill the correct option into the blank for a complete sentence
  if (/([（(]\s*[）)]|[_＿]{2,})/.test(rawStem) && correctOpt) {
    rawStem = rawStem.replace(/([（(]\s*[）)]|[_＿]{2,})/, correctOpt);
  }

  return rawStem;
}

/**
 * Calculate or safely derive 60-point scaled score from any attempt record without deleting user data.
 * Even for older records that only had raw score (e.g. 30/35), converts it to the 60-point scale (~51/60).
 */
function getRecordScaledScore(record, totalQuestionsCount = 0) {
  if (!record) return null;
  if (typeof record.scaledScore === 'number' && record.scaledScore >= 0) {
    return record.scaledScore;
  }
  if (record.maxPoints === 60 && typeof record.earnedPoints === 'number') {
    return Math.round(record.earnedPoints);
  }
  const score = Number(record.score) || 0;
  const total = Number(record.total) || totalQuestionsCount;
  if (total > 0) {
    return Math.round((score / total) * 60);
  }
  return 0;
}

const translationMemoryCache = {};

async function fetchEnglishSentenceTranslation(jpText) {
  const clean = String(jpText || '').trim();
  if (!clean) return '';
  if (translationMemoryCache[clean]) return translationMemoryCache[clean];

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=ja&tl=en&dt=t&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url);
    if (!res.ok) return '';
    const data = await res.json();
    if (Array.isArray(data?.[0])) {
      const translated = data[0].map(part => part?.[0] || '').join('').trim();
      if (translated) {
        translationMemoryCache[clean] = translated;
        return translated;
      }
    }
  } catch (_) {}
  return '';
}

const DethiTiengNhatN3Page = () => {
  const { testNumber: paramTestNum, partId: paramPartId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const [indexData, setIndexData] = useState(null);
  const [history, setHistory] = useState({});
  const [loadingIndex, setLoadingIndex] = useState(true);
  const [filterMode, setFilterMode] = useState('ALL'); // 'ALL' | 'MOCK' | 'PAST'

  const [activeTestData, setActiveTestData] = useState(null);
  const [loadingTest, setLoadingTest] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [isChecked, setIsChecked] = useState(false);
  const [openScripts, setOpenScripts] = useState({});
  const [enTranslations, setEnTranslations] = useState({});
  const [showResetModal, setShowResetModal] = useState(false);

  const historyRef = useRef(history);
  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  const requestedTranslationsRef = useRef(new Set());
  const translationEpochRef = useRef(0);
  const lastSectionRef = useRef(null);

  useEffect(() => {
    return () => {
      translationEpochRef.current += 1;
    };
  }, []);

  const activeTestCode = paramTestNum ? String(paramTestNum) : null;
  const activePartId = paramPartId ? Number(paramPartId) : 1;

  // Redirect legacy 20YYYYMM Dethitiengnhat past exam URLs to unified JLPT N3 Past Exams
  useEffect(() => {
    if (activeTestCode && /^20\d{4}$/.test(activeTestCode)) {
      const y = activeTestCode.slice(0, 4);
      const m = activeTestCode.slice(4, 6);
      const partMap = { 1: 'vocab', 3: 'grammar_reading', 4: 'listening' };
      const secSlug = partMap[activePartId] || 'vocab';
      navigate(`/levels/n3/past-questions/n3_past_${y}_${m}/${secSlug}`, { replace: true });
    }
  }, [activeTestCode, activePartId, navigate]);

  // Load index & history
  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoadingIndex(true);
      try {
        const [idx, hist] = await Promise.all([
          getDethiN3Index(),
          getDethiN3History(currentUser),
        ]);
        if (mounted) {
          setIndexData(idx);
          historyRef.current = hist || {};
          setHistory(hist || {});
        }
      } finally {
        if (mounted) setLoadingIndex(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [currentUser]);

  // Load individual test ONLY when activeTestCode is a mock test (never fetch deleted 20YYYYMM past exams during redirect)
  useEffect(() => {
    if (!activeTestCode || /^20\d{4}$/.test(activeTestCode)) {
      setActiveTestData(null);
      return;
    }
    let mounted = true;
    async function loadTest() {
      setLoadingTest(true);
      try {
        const data = await getDethiN3Test(activeTestCode);
        if (mounted) {
          setActiveTestData(data);
        }
      } finally {
        if (mounted) setLoadingTest(false);
      }
    }
    loadTest();
    return () => {
      mounted = false;
    };
  }, [activeTestCode]);

  // Restore saved attempt when switching test/part or once initial history finishes loading
  useEffect(() => {
    if (!activeTestCode || loadingIndex) return;
    setIsChecked(false);
    setOpenScripts({});
    setEnTranslations({});
    requestedTranslationsRef.current.clear();
    translationEpochRef.current += 1;
    const qid = `dttn-n3-${activeTestCode}-${activePartId}`;
    const savedRecord = historyRef.current[qid];
    if (savedRecord?.selectedAnswers && Object.keys(savedRecord.selectedAnswers).length > 0) {
      setSelectedAnswers(savedRecord.selectedAnswers);
    } else {
      setSelectedAnswers({});
    }
  }, [activeTestCode, activePartId, loadingIndex]);

  const tests = useMemo(
    () => (indexData?.tests || []).filter(t => t.categoryType !== 'past_exam' && !/^20\d{4}$/.test(String(t.testNumber || ''))),
    [indexData]
  );

  const filteredTests = useMemo(() => {
    if (filterMode === 'PAST') {
      return tests;
    }
    return tests;
  }, [tests, filterMode]);

  const totalQuestionsAcrossAll = useMemo(
    () => tests.reduce((acc, t) => acc + (t.totalQuestions || 0), 0),
    [tests]
  );

  const totalSectionPapers = useMemo(
    () => tests.reduce((acc, t) => acc + (t.sections?.length || 0), 0),
    [tests]
  );

  const currentSection = useMemo(() => {
    if (!activeTestData?.sections) return null;
    return (
      activeTestData.sections.find(s => Number(s.partId) === activePartId) ||
      activeTestData.sections[0] ||
      null
    );
  }, [activeTestData, activePartId]);

  // Populate English translations for any answered questions (either pre-enriched or fetched live)
  useEffect(() => {
    if (lastSectionRef.current !== currentSection) {
      lastSectionRef.current = currentSection;
      requestedTranslationsRef.current.clear();
      translationEpochRef.current += 1;
    }
    if (!currentSection) return;
    const epoch = translationEpochRef.current;
    const blocks = currentSection.contentBlocks || [];
    const questions = currentSection.questions || [];

    Object.keys(selectedAnswers).forEach(qKey => {
      if (requestedTranslationsRef.current.has(qKey)) return;
      const qNum = Number(qKey.replace('q_', ''));
      const block = blocks.find(b => b.type === 'question' && Number(b.questionNumber) === qNum);
      const qObj = questions.find(q => Number(q.number) === qNum);
      if (!block) return;

      requestedTranslationsRef.current.add(qKey);

      const precomputed = extractPrecomputedEnglish(block, qObj);
      if (precomputed) {
        setEnTranslations(prev => (prev[qKey] ? prev : { ...prev, [qKey]: precomputed }));
        return;
      }

      const jpSentence = buildCompleteJapaneseSentence(block);
      if (jpSentence && !/^\d+番$/.test(jpSentence)) {
        fetchEnglishSentenceTranslation(jpSentence).then(enText => {
          if (translationEpochRef.current !== epoch) return;
          if (enText) {
            setEnTranslations(prev => (prev[qKey] ? prev : { ...prev, [qKey]: enText }));
          } else {
            requestedTranslationsRef.current.delete(qKey);
          }
        });
      }
    });
  }, [currentSection, selectedAnswers]);

  const isInstantMode = Boolean(currentSection);

  // Calculate score in real time on the authentic 60-point scale (with difficulty-weighted points per question)
  const scoreSummary = useMemo(() => {
    if (!currentSection) return { earnedPoints: 0, scaledScore: 0, maxPoints: 60, correctCount: 0, totalCount: 0, answeredCount: 0, isPassed: false };
    const questions = currentSection.questions || [];
    let earnedPoints = 0;
    let correctCount = 0;
    let answeredCount = 0;

    questions.forEach(q => {
      const qKey = `q_${q.number}`;
      const pts = Number(q.points) || 1;
      const chosenIdx = selectedAnswers[qKey];
      if (chosenIdx !== undefined) {
        answeredCount += 1;
        if (chosenIdx === q.correct - 1) {
          earnedPoints += pts;
          correctCount += 1;
        }
      }
    });

    const roundedEarned = Math.round(earnedPoints * 10) / 10;
    const scaledScore = Math.min(60, Math.round(earnedPoints));
    const isPassed = scaledScore >= 19;

    return {
      earnedPoints: roundedEarned,
      scaledScore,
      maxPoints: 60,
      correctCount,
      totalCount: questions.length,
      answeredCount,
      isPassed,
    };
  }, [currentSection, selectedAnswers]);

  const handleSelectOption = useCallback(
    (qKey, optIndex) => {
      if (isChecked && !isInstantMode) return;
      if (isInstantMode && selectedAnswers[qKey] !== undefined) return;

      const newAnswers = {
        ...selectedAnswers,
        [qKey]: optIndex,
      };
      setSelectedAnswers(newAnswers);

      if (isInstantMode) {
        // Automatically persist score and attempt state without deleting existing records
        if (activeTestCode && currentSection) {
          const questions = currentSection.questions || [];
          let earnedPoints = 0;
          let correctCount = 0;
          let answeredCount = 0;

          questions.forEach(q => {
            const key = `q_${q.number}`;
            const pts = Number(q.points) || 1;
            const chosenIdx = newAnswers[key];
            if (chosenIdx !== undefined) {
              answeredCount += 1;
              if (chosenIdx === q.correct - 1) {
                earnedPoints += pts;
                correctCount += 1;
              }
            }
          });

          const qid = `dttn-n3-${activeTestCode}-${currentSection.partId}`;
          const roundedEarned = Math.round(earnedPoints * 10) / 10;
          const scaledScore = Math.min(60, Math.round(earnedPoints));
          const isPassed = scaledScore >= 19;

          const record = {
            id: qid,
            quizId: qid,
            testNumber: activeTestCode,
            partId: currentSection.partId,
            sectionKey: currentSection.id,
            score: correctCount,
            total: questions.length,
            answeredCount,
            earnedPoints: roundedEarned,
            maxPoints: 60,
            scaledScore,
            isPassed,
            selectedAnswers: newAnswers,
            status: answeredCount === questions.length ? 'completed' : 'in_progress',
            updatedAt: new Date().toISOString(),
          };

          setHistory(prev => ({ ...prev, [qid]: record }));
          saveDethiN3Record(currentUser, record);
        }
      }
    },
    [isChecked, isInstantMode, selectedAnswers, activeTestCode, currentSection, currentUser]
  );

  const handleCheckResult = async () => {
    setIsChecked(true);
    if (!activeTestCode || !currentSection) return;

    const qid = `dttn-n3-${activeTestCode}-${currentSection.partId}`;
    const record = {
      id: qid,
      quizId: qid,
      testNumber: activeTestCode,
      partId: currentSection.partId,
      sectionKey: currentSection.id,
      score: scoreSummary.correctCount,
      total: scoreSummary.totalCount,
      answeredCount: scoreSummary.answeredCount,
      earnedPoints: scoreSummary.earnedPoints,
      maxPoints: 60,
      scaledScore: scoreSummary.scaledScore,
      isPassed: scoreSummary.isPassed,
      selectedAnswers,
      status: 'completed',
      completedAt: new Date().toISOString(),
    };

    setHistory(prev => ({ ...prev, [qid]: record }));
    await saveDethiN3Record(currentUser, record);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetSheet = async () => {
    setSelectedAnswers({});
    setIsChecked(false);
    setOpenScripts({});
    setEnTranslations({});
    requestedTranslationsRef.current.clear();
    translationEpochRef.current += 1;

    if (activeTestCode && currentSection) {
      const qid = `dttn-n3-${activeTestCode}-${currentSection.partId}`;
      const record = {
        id: qid,
        quizId: qid,
        testNumber: activeTestCode,
        partId: currentSection.partId,
        sectionKey: currentSection.id,
        score: 0,
        total: currentSection.questions?.length || 0,
        answeredCount: 0,
        earnedPoints: 0,
        maxPoints: 60,
        scaledScore: 0,
        isPassed: false,
        selectedAnswers: {},
        status: 'reset',
        updatedAt: new Date().toISOString(),
      };
      setHistory(prev => ({ ...prev, [qid]: record }));
      await saveDethiN3Record(currentUser, record);
    }
  };

  if (loadingIndex) {
    return (
      <div className="dttn-hallmark-page">
        <div className="dttn-hallmark-container" style={{ paddingTop: '4rem', textAlign: 'center' }}>
          <LoadingSpinner />
          <p style={{ marginTop: '1rem', color: 'var(--dttn-text-muted)' }}>
            Loading JLPT N3 Tests...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="dttn-hallmark-page">
      <div className="dttn-hallmark-container">
        {/* Top Bar */}
        <header className="dttn-top-bar">
          <div className="dttn-brand-group">
            {activeTestCode ? (
              <button
                type="button"
                onClick={() => navigate('/dethitiengnhat/n3')}
                className="dttn-back-link"
              >
                Back to N3 Test Directory
              </button>
            ) : (
              <Link to="/levels/n3" className="dttn-back-link">
                Back to N3 Study Tracks
              </Link>
            )}
          </div>

          <div className="dttn-brand-group">
            <Link to="/levels/n3/past-questions" className="dttn-back-link">
              Official N3 Past Exams
            </Link>
            <Link to="/levels/n3/practice-tests" className="dttn-back-link">
              Full Timed Simulator
            </Link>
          </div>
        </header>

        {/* VIEW 1: Directory of 18 N3 Mock Tests */}
        {!activeTestCode && (
          <>
            <section className="dttn-hero">
              <div>
                <h1 className="dttn-hero-title">JLPT N3 Mock Tests</h1>
                <p className="dttn-hero-subtitle">
                  {tests.length} complete N3 mock test sets (#1–#11 &amp; #26–#32) with audio, reading passages, and instant scoring. Official 2010–2025 past exams are now unified in Official N3 Past Exams.
                </p>
                <div className="dttn-hero-actions">
                  <button
                    type="button"
                    onClick={() => navigate('/dethitiengnhat/n3/32/1')}
                    className="dttn-primary-btn"
                  >
                    Start Mock Test 32
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/levels/n3/past-questions')}
                    className="dttn-secondary-btn"
                  >
                    Official N3 Past Exams (30)
                  </button>
                </div>
              </div>

              {/* Signature Card */}
              <div className="dttn-signature-card">
                <div className="dttn-signature-header">
                  <span>dethitiengnhat.com N3 Mock Archive</span>
                  <span>18 Full Mock Sets</span>
                </div>
                <div className="dttn-signature-stats">
                  <div className="dttn-stat-box">
                    <div className="dttn-stat-value">{tests.length}</div>
                    <div className="dttn-stat-label">Mock test sets</div>
                  </div>
                  <div className="dttn-stat-box">
                    <div className="dttn-stat-value">{totalSectionPapers}</div>
                    <div className="dttn-stat-label">Section papers</div>
                  </div>
                  <div className="dttn-stat-box">
                    <div className="dttn-stat-value">{totalQuestionsAcrossAll}</div>
                    <div className="dttn-stat-label">Total questions</div>
                  </div>
                </div>
              </div>
            </section>

            {/* Quick Directory Bar */}
            <div style={{ marginTop: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setFilterMode('ALL')}
                className="dttn-part-tab is-active"
              >
                All Mock Tests ({tests.length})
              </button>
              <Link
                to="/levels/n3/past-questions"
                className="dttn-part-tab"
                style={{ textDecoration: 'none' }}
              >
                Official Past Exams 2010–2025 (30) &rarr;
              </Link>
            </div>

            {/* 3 Classic Sections matching dethitiengnhat.com/en/jlpt/N3 */}
            {PART_CATEGORIES.map(cat => {
              const availableTests = filteredTests.filter(t =>
                (t.sections || []).some(s => Number(s.partId) === cat.partId && s.questionCount > 0)
              );

              return (
                <section key={cat.partId} className="dttn-section-block">
                  <div className="dttn-category-banner">
                    <h2 className="dttn-category-title">{cat.categoryTitle}</h2>
                    <span className="dttn-category-count">{availableTests.length} tests</span>
                  </div>

                  <div className="dttn-list-dethi">
                    {availableTests.map(t => {
                      const secInfo = t.sections.find(s => Number(s.partId) === cat.partId);
                      const qid = `dttn-n3-${t.testNumber}-${cat.partId}`;
                      const rec = history[qid];
                      const isDone = Boolean(rec);

                      return (
                        <Link
                          key={qid}
                          to={`/dethitiengnhat/n3/${t.testNumber}/${cat.partId}`}
                          className={`dttn-cell-card ${isDone ? 'is-completed' : ''}`}
                        >
                          <div className="dttn-cell-title">
                            {cat.cellPrefix} — {formatTestLabel(t)}
                          </div>
                          <div className="dttn-cell-meta">
                            <span>{secInfo?.questionCount || 0} questions</span>
                            {isDone ? (
                              <span>
                                Score: <strong style={{ color: getRecordScaledScore(rec, secInfo?.questionCount) >= 19 ? 'var(--dttn-text-correct, #059669)' : '#dc2626' }}>
                                  {getRecordScaledScore(rec, secInfo?.questionCount)} / 60 点
                                </strong> ({rec.score}/{rec.total})
                              </span>
                            ) : (
                              <span>{secInfo?.durationMinutes || 30} min</span>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </>
        )}

        {/* VIEW 2: Classic Inline Exam Sheet (Test Number + Part Switcher + Check Result) */}
        {activeTestCode && (
          <div className="dttn-exam-wrapper">
            {loadingTest || !activeTestData ? (
              <div style={{ padding: '4rem 0', textAlign: 'center' }}>
                <LoadingSpinner />
                <p style={{ marginTop: '1rem', color: 'var(--dttn-text-muted)' }}>
                  Loading JLPT N3 Test {activeTestCode}...
                </p>
              </div>
            ) : (
              <>
                <div style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>
                      {activeTestData.title || `JLPT N3 — ${formatTestLabel(activeTestData)}`}
                    </h1>
                    <p style={{ fontSize: '0.9rem', color: 'var(--dttn-text-muted)', margin: '0.25rem 0 0 0' }}>
                      {currentSection?.enTitle || currentSection?.title} ({currentSection?.questionCount || 0} questions)
                    </p>
                  </div>

                  {/* Quick Test Selector */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <label htmlFor="dttn-test-select" style={{ fontSize: '0.875rem', color: 'var(--dttn-text-muted)' }}>
                      Switch test:
                    </label>
                    <select
                      id="dttn-test-select"
                      value={activeTestCode}
                      onChange={e => navigate(`/dethitiengnhat/n3/${e.target.value}/${activePartId}`)}
                      className="dttn-back-link"
                    >
                      {tests.map(t => (
                        <option key={t.testNumber} value={t.testNumber}>
                          {formatTestLabel(t)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="dttn-exam-sheet">
                  {/* Top Control Bar (.chuyen_trang) */}
                  <div className="dttn-chuyen-trang">
                    <div className="dttn-part-tabs">
                      {PART_CATEGORIES.map(part => {
                        const hasPart = (activeTestData.sections || []).some(
                          s => Number(s.partId) === part.partId && s.questionCount > 0
                        );
                        if (!hasPart) return null;
                        const isActive = Number(currentSection?.partId) === part.partId;
                        return (
                          <button
                            key={part.partId}
                            type="button"
                            onClick={() => navigate(`/dethitiengnhat/n3/${activeTestCode}/${part.partId}`)}
                            className={`dttn-part-tab ${isActive ? 'is-active' : ''}`}
                          >
                            {part.shortLabel}
                          </button>
                        );
                      })}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                      {isInstantMode ? (
                        <>
                          <div
                            className="dttn-instant-score-badge"
                            style={{
                              padding: '0.45rem 0.9rem',
                              borderRadius: '8px',
                              fontSize: '0.875rem',
                              fontWeight: 600,
                              backgroundColor: 'var(--dttn-bg-correct, #ecfdf5)',
                              color: 'var(--dttn-text-correct, #065f46)',
                              border: '1px solid var(--dttn-border-correct, #10b981)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.45rem',
                              flexWrap: 'wrap',
                            }}
                          >
                            <span style={{ fontWeight: 700 }}>
                              Score: {scoreSummary.scaledScore} / 60 点
                            </span>
                            <span style={{ opacity: 0.85, fontSize: '0.825rem' }}>
                              ({scoreSummary.correctCount} / {scoreSummary.totalCount} correct)
                            </span>
                            <span style={{ opacity: 0.4 }}>•</span>
                            <span>
                              Progress: {scoreSummary.answeredCount} / {scoreSummary.totalCount}
                            </span>
                            {scoreSummary.answeredCount > 0 && (
                              <>
                                <span style={{ opacity: 0.4 }}>•</span>
                                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: scoreSummary.isPassed ? 'var(--dttn-text-correct, #065f46)' : '#b91c1c' }}>
                                  {scoreSummary.isPassed ? '✓ Passed (≥19/60)' : 'Pass: ≥19/60'}
                                </span>
                              </>
                            )}
                          </div>
                          {scoreSummary.answeredCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setShowResetModal(true)}
                              className="dttn-secondary-btn"
                              style={{ padding: '0.45rem 0.9rem', fontSize: '0.875rem' }}
                            >
                              Reset Section
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          {isChecked && (
                            <button
                              type="button"
                              onClick={() => setShowResetModal(true)}
                              className="dttn-secondary-btn"
                              style={{ padding: '0.45rem 0.9rem', fontSize: '0.875rem' }}
                            >
                              Retry Section
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleCheckResult}
                            className="dttn-check-btn"
                          >
                            Check result
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Score Banner when Checked (for non-instant listening mode) */}
                  {!isInstantMode && isChecked && (
                    <div className="dttn-score-banner">
                      <div className="dttn-score-headline">
                        Result: {scoreSummary.scaledScore} / 60 点 ({scoreSummary.correctCount} / {scoreSummary.totalCount} Correct • {scoreSummary.earnedPoints} pts)
                      </div>
                      <div className="dttn-score-detail">
                        {scoreSummary.isPassed ? (
                          <span style={{ color: 'var(--dttn-text-correct, #059669)', fontWeight: 600 }}>
                            ✓ Section Passed (met official JLPT sectional pass mark of ≥ 19 / 60 点)
                          </span>
                        ) : (
                          <span style={{ color: '#dc2626', fontWeight: 600 }}>
                            ⚠ Below sectional pass mark (requires ≥ 19 / 60 点 in official JLPT)
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Render Content Blocks in exact sequential exam order */}
                  <div>
                    {(currentSection?.contentBlocks || []).map((block, bIdx) => {
                      if (block.type === 'section-header') {
                        return (
                          <div key={`hdr_${bIdx}`} className="dttn-big-item">
                            {block.text}
                          </div>
                        );
                      }

                      if (block.type === 'audio' && block.src) {
                        return (
                          <div key={`aud_${bIdx}`} className="dttn-audio-box">
                            <div className="dttn-audio-bar">
                              <span>聴解音声トラック (Listening Audio)</span>
                              <span className="dttn-audio-hint">Press Play below to start audio</span>
                            </div>
                            <div className="dttn-audio-crop">
                              <iframe
                                src={block.src}
                                allow="autoplay"
                                sandbox="allow-scripts allow-same-origin"
                                title={`Listening Audio ${bIdx}`}
                                className="dttn-audio-iframe"
                              />
                              <div
                                className="dttn-audio-popout-shield"
                                aria-hidden="true"
                              />
                            </div>
                          </div>
                        );
                      }

                      if (block.type === 'passage' && block.htmlContent) {
                        return (
                          <SafeHtml
                            key={`pas_${bIdx}`}
                            className="dttn-passage-box"
                            html={block.htmlContent}
                          />
                        );
                      }

                      if (block.type === 'question') {
                        const qNum = block.questionNumber;
                        const qKey = `q_${qNum}`;
                        const userChoice = selectedAnswers[qKey];
                        const correctIdx = block.correctOption?.index ?? 0;
                        const options = block.options || [];

                        return (
                          <div key={`q_${bIdx}_${qNum}`} className="dttn-question-item">
                            <div className="dttn-question-header">
                              <SafeHtml
                                className="dttn-question-stem"
                                html={block.questionHtml || block.questionText || `${qNum}番`}
                              />
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                                {block.points && (
                                  <span
                                    className="dttn-question-pts-tag"
                                    title={`This question is worth ${block.points} points on the 60-point scale based on JLPT difficulty`}
                                  >
                                    {block.points} pt
                                  </span>
                                )}
                                {currentSection.partId !== 4 && (
                                  <button
                                    type="button"
                                    onClick={() => speakJapanese(block.questionText)}
                                    className="dttn-tts-btn"
                                    title="Read in Japanese"
                                  >
                                    Read in Japanese
                                  </button>
                                )}
                              </div>
                            </div>

                            {block.imageUrl && (
                              <img
                                src={block.imageUrl}
                                alt={`Question ${qNum}`}
                                className="dttn-question-img"
                                loading="lazy"
                              />
                            )}

                            <div className="dttn-options-grid">
                              {options.map((optText, optIdx) => {
                                const isSelected = userChoice === optIdx;
                                const isRight = optIdx === correctIdx;

                                let stateClass = '';
                                if (isInstantMode && userChoice !== undefined) {
                                  if (isRight) {
                                    stateClass = 'is-correct-answer';
                                  } else if (isSelected) {
                                    stateClass = 'is-wrong-selected';
                                  }
                                } else if (isChecked) {
                                  if (isRight) stateClass = 'is-correct-answer';
                                  else if (isSelected && !isRight) stateClass = 'is-wrong-selected';
                                } else if (isSelected) {
                                  stateClass = 'is-selected';
                                }

                                return (
                                  <label
                                    key={optIdx}
                                    className={`dttn-option-label ${stateClass}`}
                                  >
                                    <input
                                      type="radio"
                                      name={`dttn_${activeTestCode}_${currentSection.partId}_${qNum}`}
                                      checked={isSelected}
                                      onChange={() => handleSelectOption(qKey, optIdx)}
                                      disabled={isInstantMode ? userChoice !== undefined : isChecked}
                                    />
                                    <SafeHtml as="span" html={optText} />
                                  </label>
                                );
                              })}
                            </div>

                            {/* Full English Sentence Translation (automatically shown after selecting an option) */}
                            {((isInstantMode && userChoice !== undefined) || isChecked) && enTranslations[qKey] && (
                              <div className="dttn-en-translation-bar">
                                <span className="dttn-en-translation-label">EN:</span>
                                <span>{enTranslations[qKey]}</span>
                              </div>
                            )}

                            {/* Collapsible Explanation / Reference Box (always closed until user expands) */}
                            {((isInstantMode && userChoice !== undefined) || isChecked || block.explanationHtml || block.transcript) && (
                              <div style={{ marginTop: '0.75rem' }}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenScripts(prev => ({
                                      ...prev,
                                      [qKey]: !prev[qKey],
                                    }))
                                  }
                                  className="dttn-tts-btn"
                                >
                                  {openScripts[qKey]
                                    ? currentSection.partId === 4
                                      ? '▲ Hide Script / Explanation'
                                      : '▲ Hide Explanation'
                                    : currentSection.partId === 4
                                      ? '▼ Show Script / Explanation'
                                      : '▼ Show Explanation'}
                                </button>

                                {openScripts[qKey] && (
                                  <SafeHtml
                                    className="dttn-gt-box"
                                    html={
                                      block.explanationHtml ||
                                      block.transcript ||
                                      `<div style="display:flex;flex-direction:column;gap:0.35rem;">
                                         <div style="font-weight:700;color:var(--dttn-text-correct,#059669);">
                                           ✓ 正解: ${options[correctIdx] || block.correctOption?.text || `Option ${correctIdx + 1}`}
                                         </div>
                                         ${enTranslations[qKey] ? `<div style="margin-top:2px;"><strong>【英文訳 / English】</strong>: ${enTranslations[qKey]}</div>` : ''}
                                         <div style="font-size:0.875rem;color:var(--dttn-text-muted,#4b5563);">
                                           The correct answer is Option ${correctIdx + 1}.
                                         </div>
                                       </div>`
                                    }
                                  />
                                )}
                              </div>
                            )}
                          </div>
                        );
                      }

                      return null;
                    })}
                  </div>

                  {/* Bottom Control Bar */}
                  <div className="dttn-chuyen-trang" style={{ borderTop: '1px solid var(--dttn-border-subtle)', borderBottom: 'none' }}>
                    <button
                      type="button"
                      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                      className="dttn-back-link"
                    >
                      Back to Top
                    </button>
                    {isInstantMode ? (
                      scoreSummary.answeredCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowResetModal(true)}
                          className="dttn-secondary-btn"
                        >
                          Reset Section
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={handleCheckResult}
                        className="dttn-check-btn"
                      >
                        Check result
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <ResetConfirmModal
        isOpen={showResetModal}
        onClose={() => setShowResetModal(false)}
        onConfirm={handleResetSheet}
        answeredCount={scoreSummary.answeredCount}
        totalQuestions={scoreSummary.totalCount}
        title="Reset Exam Section?"
        japaneseSubtitle="このセクションの回答をリセットしますか？"
        message="All your selected answers and score for this section will be cleared so you can retake every question from scratch."
      />
    </div>
  );
};

export default DethiTiengNhatN3Page;
