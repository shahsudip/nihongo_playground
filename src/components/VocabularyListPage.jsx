import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db } from '../firebaseConfig';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import Pagination from './Pagination.jsx';
import { ShibaSenseiIllustration } from './ui/AdventureArtwork.jsx';

export default function VocabularyListPage() {
  const { level } = useParams();
  const displayLevel = level ? level.toUpperCase() : 'N5';

  const [words, setWords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [hideEnglish, setHideEnglish] = useState(false);
  const navigate = useNavigate();

  const ITEMS_PER_PAGE = 60;

  useEffect(() => {
    setLoading(true);
    setPage(1);
    setSearchTerm('');
    const fetchVocab = async () => {
      try {
        const q = query(collection(db, 'JLPT-matome', displayLevel, 'vocablist'), orderBy('orderIndex', 'asc'));
        const snapshot = await getDocs(q);
        const fetched = [];
        snapshot.forEach((docSnap) => {
          fetched.push({ id: docSnap.id, ...docSnap.data() });
        });

        if (fetched.length > 0) {
          setWords(fetched);
          setErrorMsg(null);
        } else {
          setWords([]);
          setErrorMsg(`No vocabulary list found in database for ${displayLevel}.`);
        }
      } catch (error) {
        console.error('Error fetching vocab: ', error);
        setErrorMsg(error.message);
      } finally {
        setLoading(false);
      }
    };
    fetchVocab();
  }, [displayLevel, level]);

  const filteredWords = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return words;
    return words.filter((w) => {
      const hay = `${w.japanese || ''} ${w.hiragana || ''} ${w.romaji || ''} ${w.english || ''}`.toLowerCase();
      return hay.includes(term);
    });
  }, [words, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredWords.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const currentWords = filteredWords.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3 px-4">
        <ShibaSenseiIllustration className="w-20 h-20 animate-adventure-float" mood="happy" />
        <p className="text-base font-extrabold text-slate-700 dark:text-slate-200">
          Loading JLPT {displayLevel} Vocab Market…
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHideEnglish((prev) => !prev)}
              className={`btn-quest px-3.5 py-2 text-xs ${
                hideEnglish ? 'btn-quest-coral' : 'btn-quest-white'
              }`}
            >
              <span aria-hidden="true">{hideEnglish ? '🙈' : '👁️'}</span>
              <span>{hideEnglish ? 'Hide EN: ON' : 'Hide English'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate(`/flashcards/${level}/vocabulary_list/0`)}
              className="btn-quest btn-quest-emerald px-4 py-2 text-xs"
            >
              <span aria-hidden="true">⚡</span>
              <span>FSRS Flashcards</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/srs-review')}
              className="btn-quest btn-quest-sky px-3.5 py-2 text-xs"
            >
              <span aria-hidden="true">🧠</span>
              <span>SRS Hub</span>
            </button>
          </div>
        </div>

        {/* Zone 2 Hero Banner */}
        <div className="rounded-3xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 p-5 sm:p-6 text-white shadow-md flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="w-14 h-14 rounded-2xl bg-white/20 border-2 border-white/30 flex items-center justify-center text-3xl font-black japanese-text shrink-0">
              語
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold uppercase tracking-wider mb-1">
                <span>Zone 2 · Vocab Market</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                JLPT {displayLevel} Vocabulary List
              </h1>
              <p className="text-xs sm:text-sm text-white/90 mt-0.5 font-medium">
                Toggle Hide English to quiz yourself, or jump straight into FSRS Flashcard Review.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-3.5 py-2 rounded-2xl bg-black/15 border border-white/20 text-xs font-extrabold font-mono tabular-nums">
              {filteredWords.length} Words
            </div>
            <ShibaSenseiIllustration className="hidden md:block w-16 h-16" mood="excited" />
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
              placeholder={`Search ${displayLevel} Japanese, kana, romaji, or English…`}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-background border-2 border-border focus:border-sky-500 focus:outline-none text-sm font-medium text-foreground"
            />
          </div>
          <Pagination page={safePage} totalPages={totalPages} setPage={setPage} />
        </div>

        {/* Gamified Vocabulary Card Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4">
          {currentWords.map((word) => {
            const masterIdx = words.findIndex((item) => item.id === word.id);
            const displayNumber = masterIdx >= 0 ? masterIdx + 1 : 1;
            return (
              <button
                key={word.id}
                type="button"
                onClick={() =>
                  navigate(`/levels/${displayLevel}/vocab-details/${encodeURIComponent(word.id)}`, {
                    state: { words, globalIdx: masterIdx >= 0 ? masterIdx : 0 },
                  })
                }
                className="group text-left quest-card quest-card-interactive bg-card border-slate-200 dark:border-slate-700 hover:border-sky-400 dark:hover:border-sky-500 p-4 flex flex-col justify-between h-full cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between text-[10px] font-extrabold text-muted-foreground mb-2">
                    <span className="font-mono">#{displayNumber}</span>
                    <span className="px-1.5 py-0.5 rounded-md bg-sky-500/10 text-sky-700 dark:text-sky-300">
                      {displayLevel}
                    </span>
                  </div>

                  <div className="text-center mb-3">
                    <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white japanese-text truncate">
                      {word.japanese}
                    </p>
                    {word.hiragana && word.hiragana !== word.japanese && (
                      <p className="text-xs font-bold text-sky-600 dark:text-sky-400 mt-1 japanese-text truncate">
                        {word.hiragana}
                      </p>
                    )}
                    {word.romaji && (
                      <p className="text-[11px] text-muted-foreground italic truncate mt-0.5">
                        {word.romaji}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <div
                    className={`p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 text-center transition-all ${
                      hideEnglish ? 'blur-sm group-hover:blur-none select-none' : ''
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 line-clamp-2">
                      {word.english || '—'}
                    </p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-border/60 flex items-center justify-between text-[11px] font-extrabold text-sky-600 dark:text-sky-400">
                    <span>Word Details</span>
                    <span className="transform group-hover:translate-x-1 transition-transform">→</span>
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
