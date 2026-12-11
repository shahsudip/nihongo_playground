import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import Pagination from './Pagination.jsx';
import { ShibaSenseiIllustration } from './ui/AdventureArtwork.jsx';

export default function GrammarListPage() {
  const { level } = useParams();
  const displayLevel = level ? level.toUpperCase() : 'N5';

  const [grammars, setGrammars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [hideMeanings, setHideMeanings] = useState(false);

  const navigate = useNavigate();
  const ITEMS_PER_PAGE = 20;

  useEffect(() => {
    setLoading(true);
    setPage(1);
    setSearchTerm('');
    const fetchGrammars = async () => {
      try {
        const q = query(
          collection(db, 'JLPT-matome', displayLevel, 'grammarlist'),
          orderBy('orderIndex', 'asc')
        );
        const snapshot = await getDocs(q);
        const fetched = [];
        snapshot.forEach((docSnap) => {
          fetched.push({ id: docSnap.id, ...docSnap.data() });
        });

        if (fetched.length > 0) {
          setGrammars(fetched);
          setErrorMsg(null);
        } else {
          setGrammars([]);
          setErrorMsg(`No grammar list found in database for ${displayLevel}.`);
        }
      } catch (error) {
        console.error('Error fetching grammar: ', error);
        setErrorMsg(error.message);
      } finally {
        setLoading(false);
      }
    };
    fetchGrammars();
  }, [displayLevel]);

  const filteredGrammars = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return grammars;
    return grammars.filter((g) => {
      const hay = `${g.title || ''} ${g.meaning || ''} ${g.definition || ''} ${g.how_to_use || ''}`.toLowerCase();
      return hay.includes(term);
    });
  }, [grammars, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredGrammars.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const currentGrammars = filteredGrammars.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3 px-4">
        <ShibaSenseiIllustration className="w-20 h-20 animate-adventure-float" mood="happy" />
        <p className="text-base font-extrabold text-slate-700 dark:text-slate-200">
          Loading JLPT {displayLevel} Grammar Bridge…
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Top Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(`/levels/${level ? level.toLowerCase() : 'n5'}`)}
            className="btn-quest btn-quest-white px-3.5 py-2 text-xs"
          >
            <span>←</span>
            <span>Back to {displayLevel} Island</span>
          </button>

          <button
            type="button"
            onClick={() => setHideMeanings((prev) => !prev)}
            className={`btn-quest px-4 py-2 text-xs ${
              hideMeanings ? 'btn-quest-coral' : 'btn-quest-white'
            }`}
          >
            <span aria-hidden="true">{hideMeanings ? '🙈' : '👁️'}</span>
            <span>{hideMeanings ? 'Self-Test Mode: ON' : 'Hide Meanings'}</span>
          </button>
        </div>

        {/* Zone 3 Hero Banner */}
        <div className="rounded-3xl bg-gradient-to-r from-violet-500 via-purple-600 to-indigo-600 p-5 sm:p-6 text-white shadow-md flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="w-14 h-14 rounded-2xl bg-white/20 border-2 border-white/30 flex items-center justify-center text-3xl font-black japanese-text shrink-0">
              文
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold uppercase tracking-wider mb-1">
                <span>Zone 3 · Grammar Bridge</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                JLPT {displayLevel} Grammar List
              </h1>
              <p className="text-xs sm:text-sm text-white/90 mt-0.5 font-medium">
                Master sentence structures, formation rules, and real JLPT usage examples.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-3.5 py-2 rounded-2xl bg-black/15 border border-white/20 text-xs font-extrabold font-mono tabular-nums">
              {filteredGrammars.length} Patterns
            </div>
            <ShibaSenseiIllustration className="hidden md:block w-16 h-16" mood="happy" />
          </div>
        </div>

        {errorMsg && (
          <div className="quest-card bg-rose-50 dark:bg-rose-500/10 border-rose-400 text-rose-800 dark:text-rose-200 px-4 py-3 text-sm font-bold text-center">
            <strong>Error:</strong> {errorMsg}
          </div>
        )}

        {/* Search & Pagination Toolbar */}
        <div className="quest-card bg-card border-border p-3.5 sm:p-4 flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="relative w-full md:max-w-sm">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm" aria-hidden="true">
              🔍
            </span>
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder={`Search ${displayLevel} grammar, meaning, formation…`}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-background border-2 border-border focus:border-violet-500 focus:outline-none text-sm font-medium text-foreground"
            />
          </div>
          <Pagination page={safePage} totalPages={totalPages} setPage={setPage} />
        </div>

        {/* Gamified Grammar Quest Cards */}
        <div id="grammar-list" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {currentGrammars.map((grammar) => {
            const masterIdx = grammars.findIndex((item) => item.id === grammar.id);
            const displayNumber = masterIdx >= 0 ? masterIdx + 1 : 1;
            return (
              <button
                key={grammar.id}
                type="button"
                onClick={() =>
                  navigate(`/levels/${displayLevel}/grammar-details/${encodeURIComponent(grammar.id)}`, {
                    state: { grammars, globalIdx: masterIdx >= 0 ? masterIdx : 0 },
                  })
                }
                className="group text-left quest-card quest-card-interactive bg-card border-slate-200 dark:border-slate-700 hover:border-violet-400 dark:hover:border-violet-500 p-5 flex flex-col justify-between h-full cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-lg bg-violet-500/15 text-violet-700 dark:text-violet-300 text-[11px] font-extrabold font-mono">
                      #{displayNumber} · {displayLevel}
                    </span>
                    <span className="text-[11px] font-extrabold text-violet-600 dark:text-violet-400">
                      Study Pattern →
                    </span>
                  </div>

                  <h2 className="text-xl font-black text-slate-900 dark:text-white japanese-text group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                    {grammar.title}
                  </h2>

                  {grammar.how_to_use && (
                    <div className="px-3 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-500/10 border border-violet-200/80 dark:border-violet-500/25 text-xs font-bold text-violet-900 dark:text-violet-200 japanese-text">
                      <span className="uppercase tracking-wider text-[10px] opacity-75 mr-1.5">Formation:</span>
                      {grammar.how_to_use}
                    </div>
                  )}

                  <div
                    className={`space-y-1 transition-all ${
                      hideMeanings ? 'blur-sm group-hover:blur-none select-none' : ''
                    }`}
                  >
                    {grammar.meaning && (
                      <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                        {grammar.meaning}
                      </p>
                    )}
                    {grammar.definition && (
                      <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">
                        {grammar.definition}
                      </p>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom Pagination */}
        <div className="flex justify-center pt-2">
          <Pagination page={safePage} totalPages={totalPages} setPage={setPage} />
        </div>
      </div>
    </div>
  );
}
