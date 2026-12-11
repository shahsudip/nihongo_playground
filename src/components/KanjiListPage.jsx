import React, { useState, useEffect, useMemo } from 'react';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { useParams, useNavigate } from 'react-router-dom';
import { db } from '../firebaseConfig';
import Pagination from './Pagination.jsx';
import { ShibaSenseiIllustration } from './ui/AdventureArtwork.jsx';

export default function KanjiListPage() {
  const { level } = useParams();
  const displayLevel = level ? level.toUpperCase() : 'N5';
  const navigate = useNavigate();

  const [kanjis, setKanjis] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [hideMeanings, setHideMeanings] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const ITEMS_PER_PAGE = 50;

  useEffect(() => {
    setLoading(true);
    setPage(1);
    setSearchTerm('');
    const fetchKanjis = async () => {
      try {
        const q = query(collection(db, 'JLPT-matome', displayLevel, 'kanjilist'), orderBy('orderIndex', 'asc'));
        const snapshot = await getDocs(q);
        const fetched = [];
        snapshot.forEach((docSnap) => {
          fetched.push({ id: docSnap.id, ...docSnap.data() });
        });
        setKanjis(fetched);
      } catch (error) {
        console.error('Error fetching kanjis: ', error);
        setErrorMsg(error.message);
      } finally {
        setLoading(false);
      }
    };
    fetchKanjis();
  }, [displayLevel]);

  const filteredKanjis = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return kanjis;
    return kanjis.filter((k) => {
      const hay = `${k.kanji || ''} ${k.meaning || ''} ${k.onyomi || ''} ${k.kunyomi || ''}`.toLowerCase();
      return hay.includes(term);
    });
  }, [kanjis, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredKanjis.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const currentKanjis = filteredKanjis.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3 px-4">
        <ShibaSenseiIllustration className="w-20 h-20 animate-adventure-float" mood="happy" />
        <p className="text-base font-extrabold text-slate-700 dark:text-slate-200">
          Loading JLPT {displayLevel} Kanji Village…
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

        {/* Zone 1 Hero Banner */}
        <div className="rounded-3xl bg-gradient-to-r from-emerald-500 via-emerald-600 to-teal-600 p-5 sm:p-6 text-white shadow-md flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="w-14 h-14 rounded-2xl bg-white/20 border-2 border-white/30 flex items-center justify-center text-3xl font-black japanese-text shrink-0">
              漢
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold uppercase tracking-wider mb-1">
                <span>Zone 1 · Kanji Village</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                JLPT {displayLevel} Kanji List
              </h1>
              <p className="text-xs sm:text-sm text-white/90 mt-0.5 font-medium">
                Tap any Kanji tile to inspect stroke order, On/Kun readings, and compound words.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-3.5 py-2 rounded-2xl bg-black/15 border border-white/20 text-xs font-extrabold font-mono tabular-nums">
              {filteredKanjis.length} Kanji
            </div>
            <ShibaSenseiIllustration className="hidden md:block w-16 h-16" mood="happy" />
          </div>
        </div>

        {errorMsg && (
          <div className="quest-card bg-rose-50 dark:bg-rose-500/10 border-rose-400 text-rose-800 dark:text-rose-200 px-4 py-3 text-sm font-bold text-center">
            <strong>Error:</strong> {errorMsg}
          </div>
        )}

        {kanjis.length === 0 && !errorMsg && (
          <div className="quest-card bg-amber-50 dark:bg-amber-500/10 border-amber-400 text-amber-900 dark:text-amber-200 px-4 py-4 text-sm font-bold text-center">
            No Kanji found in database for JLPT {displayLevel}.
          </div>
        )}

        {/* Search & Top Pagination Toolbar */}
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
              placeholder={`Search ${displayLevel} kanji, meaning, reading…`}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-background border-2 border-border focus:border-emerald-500 focus:outline-none text-sm font-medium text-foreground"
            />
          </div>
          <Pagination page={safePage} totalPages={totalPages} setPage={setPage} />
        </div>

        {/* Gamified Kanji Tile Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-4">
          {currentKanjis.map((kanji) => {
            const masterIdx = kanjis.findIndex((item) => item.id === kanji.id);
            const displayNumber = masterIdx >= 0 ? masterIdx + 1 : 1;
            return (
              <button
                key={kanji.id}
                type="button"
                onClick={() =>
                  navigate(`/levels/${displayLevel}/kanji-details/${encodeURIComponent(kanji.id)}`, {
                    state: { kanjis, globalIdx: masterIdx >= 0 ? masterIdx : 0 },
                  })
                }
                className="group text-left quest-card quest-card-interactive bg-card border-slate-200 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-500 p-3.5 flex flex-col justify-between h-full cursor-pointer"
              >
                <div className="flex items-center justify-between text-[10px] font-extrabold text-muted-foreground mb-1">
                  <span className="font-mono">#{displayNumber}</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                    {displayLevel}
                  </span>
                </div>

                <div className="text-center my-2">
                  <div className="text-5xl sm:text-6xl font-black text-slate-900 dark:text-white japanese-text leading-none group-hover:scale-105 transition-transform">
                    {kanji.kanji}
                  </div>
                </div>

                <div
                  className={`mt-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 text-center space-y-0.5 transition-all ${
                    hideMeanings ? 'blur-sm group-hover:blur-none select-none' : ''
                  }`}
                >
                  <p className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 truncate">
                    {kanji.meaning || '—'}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 truncate japanese-text">
                    {kanji.onyomi || kanji.kunyomi || '—'}
                  </p>
                </div>

                <div className="mt-3 pt-2 border-t border-border/60 flex items-center justify-between text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                  <span>Inspect</span>
                  <span className="transform group-hover:translate-x-1 transition-transform">→</span>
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
