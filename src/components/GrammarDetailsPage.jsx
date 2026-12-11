import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { ShibaSenseiIllustration } from './ui/AdventureArtwork.jsx';

export default function GrammarDetailsPage() {
  const { level, id } = useParams();
  const displayLevel = level ? level.toUpperCase() : 'N5';
  const location = useLocation();
  const navigate = useNavigate();

  const stateGrammars = useMemo(() => location.state?.grammars || [], [location.state]);
  const globalIdx = typeof location.state?.globalIdx === 'number' ? location.state.globalIdx : -1;

  const [grammar, setGrammar] = useState(stateGrammars[globalIdx] || null);
  const [loading, setLoading] = useState(!stateGrammars[globalIdx]);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (stateGrammars[globalIdx]) {
      setGrammar(stateGrammars[globalIdx]);
      setLoading(false);
      return;
    }
    if (!id || !level) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const fetchGrammar = async () => {
      setLoading(true);
      try {
        const docRef = doc(db, 'JLPT-matome', displayLevel, 'grammarlist', decodeURIComponent(id));
        const docSnap = await getDoc(docRef);
        if (!cancelled && docSnap.exists()) {
          setGrammar({ id: docSnap.id, ...docSnap.data() });
        }
      } catch (err) {
        console.error('Error fetching grammar:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchGrammar();
    return () => {
      cancelled = true;
    };
  }, [globalIdx, id, level, displayLevel, stateGrammars]);

  const hasPrev = globalIdx > 0 && stateGrammars.length > 0;
  const hasNext = globalIdx >= 0 && globalIdx < stateGrammars.length - 1;

  const goPrev = useCallback(() => {
    if (hasPrev) {
      navigate(`/levels/${level}/grammar-details/${encodeURIComponent(stateGrammars[globalIdx - 1].id)}`, {
        state: { grammars: stateGrammars, globalIdx: globalIdx - 1 },
      });
    }
  }, [hasPrev, navigate, level, stateGrammars, globalIdx]);

  const goNext = useCallback(() => {
    if (hasNext) {
      navigate(`/levels/${level}/grammar-details/${encodeURIComponent(stateGrammars[globalIdx + 1].id)}`, {
        state: { grammars: stateGrammars, globalIdx: globalIdx + 1 },
      });
    }
  }, [hasNext, navigate, level, stateGrammars, globalIdx]);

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
        <p className="text-base font-extrabold">Loading Grammar Pattern…</p>
      </div>
    );
  }

  if (!grammar) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-lg font-extrabold">Grammar details not found.</p>
        <Link to={`/levels/${level}/grammar-list`} className="btn-quest btn-quest-emerald px-5 py-2.5 text-sm">
          ← Back to Grammar Bridge
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to={`/levels/${level}/grammar-list`} className="btn-quest btn-quest-white px-3.5 py-2 text-xs">
            <span>←</span>
            <span>Back to {displayLevel} Grammar Bridge</span>
          </Link>
          {stateGrammars.length > 0 && globalIdx >= 0 && (
            <span className="px-3 py-1.5 rounded-xl bg-violet-500/15 border-2 border-violet-500/30 text-violet-700 dark:text-violet-300 text-xs font-extrabold font-mono">
              #{globalIdx + 1} / {stateGrammars.length}
            </span>
          )}
        </div>

        {/* Grammar Hero Card */}
        <div className="rounded-3xl bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-600 p-6 sm:p-8 text-white shadow-md text-center space-y-2.5">
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold uppercase tracking-wider">
            <span>JLPT {displayLevel} Grammar Pattern</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black japanese-text tracking-wide">
            {grammar.title}
          </h1>
          <p className="text-base sm:text-xl font-bold text-violet-100">
            {grammar.meaning || '—'}
          </p>
        </div>

        {/* Formation & Definition */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="quest-card bg-violet-50/70 dark:bg-violet-500/10 border-violet-300 dark:border-violet-500/30 p-5 space-y-1.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-violet-700 dark:text-violet-300">
              🔧 Formation (How to Use)
            </div>
            <p className="text-base font-black text-foreground japanese-text leading-relaxed">
              {grammar.how_to_use || 'Noun/Adjective/Verb + specific ending.'}
            </p>
          </div>
          <div className="quest-card bg-card border-slate-200 dark:border-slate-700 p-5 space-y-1.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              📘 Definition &amp; Nuance
            </div>
            <p className="text-sm sm:text-base font-medium text-foreground leading-relaxed">
              {grammar.definition || 'Used to indicate a specific grammatical expression.'}
            </p>
          </div>
        </div>

        {/* Common vs Formal Usage Table */}
        {grammar.table && grammar.table.length > 0 && (
          <div className="quest-card bg-card border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-5 py-3 border-b border-border bg-slate-50 dark:bg-slate-800/60 text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
              Common vs Formal Conjugation
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-center text-sm sm:text-base">
                <thead>
                  <tr className="border-b border-border bg-slate-50/60 dark:bg-slate-800/30">
                    <th className="px-4 py-3 font-extrabold text-foreground">Common Usage</th>
                    <th className="px-4 py-3 font-extrabold text-foreground border-l border-border">Formal Usage</th>
                  </tr>
                </thead>
                <tbody>
                  {grammar.table.map((row, i) => (
                    <tr key={i} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-3 font-semibold japanese-text">{row.common || '—'}</td>
                      <td className="px-4 py-3 font-semibold japanese-text border-l border-border/60">{row.formal || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Context, Limitations & Frequency */}
        <div className="quest-card bg-card border-slate-200 dark:border-slate-700 p-5 space-y-5">
          <div>
            <span className="inline-block px-3 py-1 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold mb-2">
              💡 When to Use
            </span>
            <p className="text-sm sm:text-base text-foreground leading-relaxed">
              {grammar.when_to_use || 'Typically used in written and spoken Japanese.'}
            </p>
          </div>

          {grammar.limitations && grammar.limitations.length > 0 && (
            <div>
              <span className="inline-block px-3 py-1 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-extrabold mb-2">
                ⚠️ Limitations &amp; Notes
              </span>
              <ul className="list-disc list-inside space-y-1.5 text-sm sm:text-base text-foreground">
                {grammar.limitations.map((lim, i) => (
                  <li key={i} className="leading-relaxed">{lim}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
              Usage Frequency
            </span>
            <div className="flex items-center gap-1.5">
              {Array.from({ length: 10 }).map((_, i) => (
                <span key={i} className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              ))}
              <span className="ml-2 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                Very Frequent
              </span>
            </div>
          </div>
        </div>

        {/* Example Sentences */}
        {grammar.examples && grammar.examples.length > 0 && (
          <div className="quest-card bg-card border-slate-200 dark:border-slate-700 p-5 space-y-4">
            <h2 className="text-sm sm:text-base font-black text-foreground flex items-center gap-2">
              <span aria-hidden="true">💬</span>
              <span>Examples using {grammar.title}</span>
            </h2>
            <div className={`grid gap-3 ${grammar.examples.length > 1 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
              {grammar.examples.map((ex, i) => (
                <div
                  key={i}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border-2 border-border/80 space-y-1.5"
                >
                  <p className="text-base sm:text-lg font-extrabold text-foreground japanese-text leading-relaxed">
                    {ex.japanese}
                  </p>
                  {ex.hiragana && ex.hiragana !== ex.japanese && (
                    <p className="text-xs font-semibold text-violet-700 dark:text-violet-400 japanese-text">{ex.hiragana}</p>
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
            ← Previous Pattern
          </button>
          <button
            type="button"
            onClick={() => navigate(`/levels/${level}/grammar-list`)}
            className="btn-quest btn-quest-white px-4 py-2.5 text-xs"
          >
            All Grammar
          </button>
          <button
            type="button"
            onClick={goNext}
            disabled={!hasNext}
            className="btn-quest btn-quest-emerald px-4 py-2.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Next Pattern →
          </button>
        </div>
      </div>
    </div>
  );
}
