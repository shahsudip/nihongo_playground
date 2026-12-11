import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { ShibaSenseiIllustration } from './ui/AdventureArtwork.jsx';
import KanjiStrokeAnimator from './ui/KanjiStrokeAnimator.jsx';

function parseExampleItem(ex) {
  if (typeof ex === 'string') {
    const match = ex.match(/\[JPN\](.*)\[JPN_KANA\](.*)\[ROMAJI\](.*)\[ENG\](.*)/);
    if (match) {
      return {
        jp: match[1].trim(),
        kana: match[2].trim(),
        romaji: match[3].trim(),
        eng: match[4].trim(),
      };
    }
    return { raw: ex };
  }
  if (ex && typeof ex === 'object') {
    return {
      jp: ex.japanese?.trim(),
      kana: ex.hiragana?.trim(),
      romaji: ex.romaji?.trim(),
      eng: ex.english?.trim(),
    };
  }
  return { raw: '' };
}

export default function KanjiDetailsPage() {
  const { level, id } = useParams();
  const displayLevel = level ? level.toUpperCase() : 'N5';
  const location = useLocation();
  const navigate = useNavigate();

  const stateKanjis = useMemo(() => location.state?.kanjis || [], [location.state]);
  const globalIdx = typeof location.state?.globalIdx === 'number' ? location.state.globalIdx : -1;

  const [kanji, setKanji] = useState(stateKanjis[globalIdx] || null);
  const [loading, setLoading] = useState(!stateKanjis[globalIdx]);
  const [drawKey, setDrawKey] = useState(0);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (stateKanjis[globalIdx]) {
      setKanji(stateKanjis[globalIdx]);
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
        const snap = await getDoc(doc(db, 'JLPT-matome', displayLevel, 'kanjilist', decodeURIComponent(id)));
        if (!cancelled && snap.exists()) {
          setKanji({ id: snap.id, ...snap.data() });
        }
      } catch (err) {
        console.error('Error fetching kanji detail:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchSingle();
    return () => {
      cancelled = true;
    };
  }, [globalIdx, id, level, displayLevel, stateKanjis]);

  const hasPrev = globalIdx > 0 && stateKanjis.length > 0;
  const hasNext = globalIdx >= 0 && globalIdx < stateKanjis.length - 1;

  const goPrev = useCallback(() => {
    if (hasPrev) {
      navigate(`/levels/${level}/kanji-details/${encodeURIComponent(stateKanjis[globalIdx - 1].id)}`, {
        state: { kanjis: stateKanjis, globalIdx: globalIdx - 1 },
      });
    }
  }, [hasPrev, navigate, level, stateKanjis, globalIdx]);

  const goNext = useCallback(() => {
    if (hasNext) {
      navigate(`/levels/${level}/kanji-details/${encodeURIComponent(stateKanjis[globalIdx + 1].id)}`, {
        state: { kanjis: stateKanjis, globalIdx: globalIdx + 1 },
      });
    }
  }, [hasNext, navigate, level, stateKanjis, globalIdx]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goPrev, goNext]);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3 px-4">
        <ShibaSenseiIllustration className="w-20 h-20 animate-adventure-float" mood="happy" />
        <p className="text-base font-extrabold">Loading Kanji…</p>
      </div>
    );
  }

  if (!kanji) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-lg font-extrabold">Kanji details not found.</p>
        <Link to={`/levels/${level}/kanji-list`} className="btn-quest btn-quest-emerald px-5 py-2.5 text-sm">
          ← Back to Kanji Village
        </Link>
      </div>
    );
  }

  const sentenceList = kanji.exampleSentences || kanji.sentenceExamples || [];

  return (
    <div className="min-h-screen bg-background text-foreground pb-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to={`/levels/${level}/kanji-list`} className="btn-quest btn-quest-white px-3.5 py-2 text-xs">
            <span>←</span>
            <span>Back to {displayLevel} Kanji Village</span>
          </Link>
          {stateKanjis.length > 0 && globalIdx >= 0 && (
            <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border-2 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold font-mono">
              #{globalIdx + 1} / {stateKanjis.length}
            </span>
          )}
        </div>

        {/* Kanji Hero Specimen Card (Auto-Drawing Stroke Order Right at Top) */}
        <div className="rounded-3xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-600 p-6 sm:p-8 text-white shadow-md">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="flex flex-col items-center gap-2 shrink-0">
              <div className="w-36 h-36 sm:w-40 sm:h-40 rounded-3xl bg-white text-slate-900 border-4 border-white/60 shadow-lg flex items-center justify-center overflow-hidden">
                <KanjiStrokeAnimator
                  char={kanji.kanji}
                  fallbackSvg={kanji.kanjiDrawingSetupCode}
                  replayKey={drawKey}
                />
              </div>
              <button
                type="button"
                onClick={() => setDrawKey((k) => k + 1)}
                className="px-3 py-1 rounded-xl bg-white/20 hover:bg-white/30 border border-white/30 text-white text-[11px] font-extrabold transition-colors cursor-pointer"
              >
                ↻ Replay Stroke
              </button>
            </div>

            <div className="text-center sm:text-left space-y-2 flex-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold uppercase tracking-wider">
                  JLPT {displayLevel} Kanji
                </span>
                {kanji.strokeCount && (
                  <span className="px-2.5 py-0.5 rounded-full bg-black/20 text-[11px] font-extrabold">
                    {kanji.strokeCount} Strokes
                  </span>
                )}
              </div>
              <div className="text-2xl sm:text-3xl font-black tracking-tight">
                {kanji.meaning || '—'}
              </div>
              <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
                <span className="px-3 py-1 rounded-xl bg-rose-500/90 text-white text-xs font-extrabold japanese-text">
                  音 Onyomi: {kanji.onyomi || '—'}
                </span>
                <span className="px-3 py-1 rounded-xl bg-sky-500/90 text-white text-xs font-extrabold japanese-text">
                  訓 Kunyomi: {kanji.kunyomi || '—'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Word Examples */}
        {kanji.wordExamples && kanji.wordExamples.length > 0 && (
          <div className="quest-card bg-card border-slate-200 dark:border-slate-700 p-5 space-y-4">
            <h2 className="text-sm sm:text-base font-black text-foreground flex items-center gap-2">
              <span aria-hidden="true">🧩</span>
              <span>Compound Words with {kanji.kanji}</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {kanji.wordExamples.map((ex, i) => {
                const parsed = parseExampleItem(ex);
                if (parsed.raw) {
                  return (
                    <div key={i} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-border font-bold japanese-text">
                      {parsed.raw}
                    </div>
                  );
                }
                return (
                  <div
                    key={i}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border-2 border-border/80 space-y-1"
                  >
                    {parsed.jp && <p className="text-xl font-black text-foreground japanese-text">{parsed.jp}</p>}
                    {parsed.kana && parsed.kana !== parsed.jp && (
                      <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 japanese-text">{parsed.kana}</p>
                    )}
                    {parsed.romaji && <p className="text-xs text-muted-foreground font-mono">{parsed.romaji}</p>}
                    {parsed.eng && (
                      <p className="text-sm font-bold text-foreground pt-1.5 border-t border-border/60">{parsed.eng}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Example Sentences */}
        {sentenceList.length > 0 && (
          <div className="quest-card bg-card border-slate-200 dark:border-slate-700 p-5 space-y-4">
            <h2 className="text-sm sm:text-base font-black text-foreground flex items-center gap-2">
              <span aria-hidden="true">💬</span>
              <span>Example Sentences</span>
            </h2>
            <div className={`grid gap-3 ${sentenceList.length > 1 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
              {sentenceList.map((ex, i) => {
                const parsed = parseExampleItem(ex);
                if (parsed.raw) {
                  return (
                    <div key={i} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-border font-semibold japanese-text">
                      {parsed.raw}
                    </div>
                  );
                }
                return (
                  <div
                    key={i}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border-2 border-border/80 space-y-1.5"
                  >
                    {parsed.jp && <p className="text-base sm:text-lg font-extrabold text-foreground japanese-text leading-relaxed">{parsed.jp}</p>}
                    {parsed.kana && parsed.kana !== parsed.jp && (
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 japanese-text">{parsed.kana}</p>
                    )}
                    {parsed.romaji && <p className="text-xs text-muted-foreground font-mono">{parsed.romaji}</p>}
                    {parsed.eng && (
                      <p className="text-sm font-bold text-foreground pt-1.5 border-t border-border/60">{parsed.eng}</p>
                    )}
                  </div>
                );
              })}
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
            ← Previous Kanji
          </button>
          <button
            type="button"
            onClick={() => navigate(`/levels/${level}/kanji-list`)}
            className="btn-quest btn-quest-white px-4 py-2.5 text-xs"
          >
            All Kanji
          </button>
          <button
            type="button"
            onClick={goNext}
            disabled={!hasNext}
            className="btn-quest btn-quest-emerald px-4 py-2.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Next Kanji →
          </button>
        </div>
      </div>
    </div>
  );
}
