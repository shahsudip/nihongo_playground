import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { ShibaSenseiIllustration } from './ui/AdventureArtwork.jsx';

export default function VocabDetailsPage() {
  const { level, id } = useParams();
  const displayLevel = level ? level.toUpperCase() : 'N5';
  const location = useLocation();
  const navigate = useNavigate();

  const stateWords = useMemo(() => location.state?.words || [], [location.state]);
  const globalIdx = typeof location.state?.globalIdx === 'number' ? location.state.globalIdx : -1;

  const [word, setWord] = useState(stateWords[globalIdx] || null);
  const [loading, setLoading] = useState(!stateWords[globalIdx]);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (stateWords[globalIdx]) {
      setWord(stateWords[globalIdx]);
      setLoading(false);
      return;
    }
    if (!id || !level) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const fetchSingle = async () => {
      setLoading(true);
      try {
        const snap = await getDoc(doc(db, 'JLPT-matome', displayLevel, 'vocablist', decodeURIComponent(id)));
        if (!cancelled && snap.exists()) {
          setWord({ id: snap.id, ...snap.data() });
        }
      } catch (err) {
        console.error('Error fetching vocab detail:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchSingle();
    return () => {
      cancelled = true;
    };
  }, [globalIdx, id, level, displayLevel, stateWords]);

  const hasPrev = globalIdx > 0 && stateWords.length > 0;
  const hasNext = globalIdx >= 0 && globalIdx < stateWords.length - 1;

  const goPrev = useCallback(() => {
    if (hasPrev) {
      navigate(`/levels/${level}/vocab-details/${encodeURIComponent(stateWords[globalIdx - 1].id)}`, {
        state: { words: stateWords, globalIdx: globalIdx - 1 },
      });
    }
  }, [hasPrev, navigate, level, stateWords, globalIdx]);

  const goNext = useCallback(() => {
    if (hasNext) {
      navigate(`/levels/${level}/vocab-details/${encodeURIComponent(stateWords[globalIdx + 1].id)}`, {
        state: { words: stateWords, globalIdx: globalIdx + 1 },
      });
    }
  }, [hasNext, navigate, level, stateWords, globalIdx]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goPrev, goNext]);

  const speakJapanese = (text) => {
    if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ja-JP';
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3 px-4">
        <ShibaSenseiIllustration className="w-20 h-20 animate-adventure-float" mood="happy" />
        <p className="text-base font-extrabold">Loading Vocabulary…</p>
      </div>
    );
  }

  if (!word) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-lg font-extrabold">Vocabulary details not found.</p>
        <Link to={`/levels/${level}/vocabulary-list`} className="btn-quest btn-quest-sky px-5 py-2.5 text-sm">
          ← Back to Vocab Market
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to={`/levels/${level}/vocabulary-list`} className="btn-quest btn-quest-white px-3.5 py-2 text-xs">
            <span>←</span>
            <span>Back to {displayLevel} Vocab Market</span>
          </Link>
          {stateWords.length > 0 && globalIdx >= 0 && (
            <span className="px-3 py-1.5 rounded-xl bg-sky-500/15 border-2 border-sky-500/30 text-sky-700 dark:text-sky-300 text-xs font-extrabold font-mono">
              #{globalIdx + 1} / {stateWords.length}
            </span>
          )}
        </div>

        {/* Vocabulary Hero Card */}
        <div className="rounded-3xl bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600 p-6 sm:p-8 text-white shadow-md text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold uppercase tracking-wider">
            <span>JLPT {displayLevel} Vocabulary</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black japanese-text tracking-wide">
            {word.japanese}
          </h1>
          {word.hiragana && word.hiragana !== word.japanese && (
            <p className="text-lg sm:text-xl font-bold text-sky-100 japanese-text">{word.hiragana}</p>
          )}
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={() => speakJapanese(word.hiragana || word.japanese)}
              className="btn-quest btn-quest-white px-4 py-2 text-xs"
            >
              <span aria-hidden="true">🔊</span>
              <span>Listen Pronunciation</span>
            </button>
          </div>
        </div>

        {/* Meaning / Hiragana / Romaji Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="quest-card bg-card border-slate-200 dark:border-slate-700 p-4 text-center">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400 mb-1">
              English Meaning
            </div>
            <p className="text-base font-black text-foreground">{word.english || '—'}</p>
          </div>
          <div className="quest-card bg-card border-slate-200 dark:border-slate-700 p-4 text-center">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1">
              Hiragana
            </div>
            <p className="text-base font-black text-foreground japanese-text">{word.hiragana || '—'}</p>
          </div>
          <div className="quest-card bg-card border-slate-200 dark:border-slate-700 p-4 text-center">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">
              Romaji
            </div>
            <p className="text-base font-black text-foreground font-mono">{word.romaji || '—'}</p>
          </div>
        </div>

        {/* Example Sentences */}
        {word.examples && word.examples.length > 0 && (
          <div className="quest-card bg-card border-slate-200 dark:border-slate-700 p-5 space-y-4">
            <h2 className="text-sm sm:text-base font-black text-foreground flex items-center gap-2">
              <span aria-hidden="true">💬</span>
              <span>Examples using {word.japanese}</span>
            </h2>
            <div className={`grid gap-3 ${word.examples.length > 1 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
              {word.examples.map((ex, i) => (
                <div
                  key={i}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border-2 border-border/80 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-base sm:text-lg font-extrabold text-foreground japanese-text leading-relaxed">
                      {ex.japanese}
                    </p>
                    <button
                      type="button"
                      onClick={() => speakJapanese(ex.japanese)}
                      className="shrink-0 w-8 h-8 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center hover:bg-sky-500/25 cursor-pointer"
                      aria-label="Play example audio"
                    >
                      🔊
                    </button>
                  </div>
                  {ex.hiragana && ex.hiragana !== ex.japanese && (
                    <p className="text-xs font-semibold text-sky-700 dark:text-sky-400 japanese-text">{ex.hiragana}</p>
                  )}
                  {ex.romaji && <p className="text-xs text-muted-foreground font-mono">{ex.romaji}</p>}
                  <p className="text-sm font-bold text-foreground pt-1.5 border-t border-border/60">{ex.english}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Prev / List / Next Footer */}
        <div className="quest-card bg-card border-border p-3.5 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={goPrev}
            disabled={!hasPrev}
            className="btn-quest btn-quest-white px-4 py-2.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed"
          >
            ← Previous Word
          </button>
          <button
            type="button"
            onClick={() => navigate(`/levels/${level}/vocabulary-list`)}
            className="btn-quest btn-quest-white px-4 py-2.5 text-xs"
          >
            All Words
          </button>
          <button
            type="button"
            onClick={goNext}
            disabled={!hasNext}
            className="btn-quest btn-quest-sky px-4 py-2.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Next Word →
          </button>
        </div>
      </div>
    </div>
  );
}
