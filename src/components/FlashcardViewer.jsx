import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../firebaseConfig';
import { useAuth } from '../context/AuthContext';
import { collection, doc, getDoc, getDocs, setDoc, query } from 'firebase/firestore';
import LoadingSpinner from '../utils/loading_spinner.jsx';
import KanjiStrokeAnimator from './ui/KanjiStrokeAnimator.jsx';
import {
  Rating,
  createEmptyCard,
  getSchedulingPreviews,
  applyReview,
  saveCardReviewToDB,
  hydrateCard,
} from '../utils/fsrsEngine';
import { getAssetUrl } from '../utils/ankiDecksCatalog';

const SpeakerIcon = ({ onClick, size = 'md', label = 'Listen (Hotkey: R)' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`rounded-xl bg-background/90 border-2 border-border hover:border-emerald-400 transition-all inline-flex items-center justify-center text-foreground cursor-pointer active:scale-95 ${
      size === 'sm' ? 'p-1.5' : 'p-2'
    }`}
    title={label}
    aria-label={label}
  >
    <svg
      className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path d="M0 0h24v24H0z" fill="none" />
      <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
    </svg>
  </button>
);

let _speechWarmedUp = false;
const warmUpSpeechSynthesis = () => {
  if (_speechWarmedUp || !window.speechSynthesis) return;
  _speechWarmedUp = true;
  const silence = new SpeechSynthesisUtterance('');
  silence.volume = 0;
  window.speechSynthesis.speak(silence);
};

const speak = (text, lang = 'ja-JP') => {
  if (!window.speechSynthesis || !text) return;
  warmUpSpeechSynthesis();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.rate = 0.9;
  const voices = window.speechSynthesis.getVoices();
  const match = voices.find((v) => v.lang === lang || v.lang.startsWith(lang.split('-')[0]));
  if (match) utterance.voice = match;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
};

function getCardVisualEndpoint() {
  const configured = (import.meta.env.VITE_AI_EXAM_WORKER_URL || '').trim();
  if (configured) {
    try {
      const url = new URL(configured);
      url.pathname = '/api/generate-card-visual';
      return url.toString();
    } catch {
      return '';
    }
  }
  return import.meta.env.DEV ? '/api/generate-card-visual' : '';
}

function safeVisualDocId(cardId) {
  return encodeURIComponent(String(cardId || 'card').replace(/\//g, '_')).slice(0, 180);
}

function compressBase64ToJpeg(mimeType, base64, maxSize = 384) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = maxSize;
        canvas.height = maxSize;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFDF8';
        ctx.fillRect(0, 0, maxSize, maxSize);
        ctx.drawImage(img, 0, 0, maxSize, maxSize);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Could not decode generated image.'));
    img.src = `data:${mimeType || 'image/png'};base64,${base64}`;
  });
}

function parseCompoundsList(rawList, maxItems = 4) {
  if (!Array.isArray(rawList)) return [];
  const out = [];
  for (const item of rawList) {
    if (!item) continue;
    if (typeof item === 'string') {
      const m = item.match(/\[JPN\]([\s\S]*?)\[JPN_KANA\]([\s\S]*?)\[ROMAJI\]([\s\S]*?)\[ENG\]([\s\S]*)/);
      if (m) {
        out.push({ jp: m[1].trim(), kana: m[2].trim(), en: m[4].trim() });
      }
    } else if (typeof item === 'object') {
      const jp = String(item.japanese || item.word || item.jp || '').trim();
      const kana = String(item.hiragana || item.reading || item.kana || '').trim();
      const en = String(item.english || item.meaning || item.en || '').trim();
      if (jp) out.push({ jp, kana, en });
    }
    if (out.length >= maxItems) break;
  }
  return out;
}

function parseFirstExample(examples) {
  if (!Array.isArray(examples) || examples.length === 0) return null;
  const ex = examples[0];
  if (!ex) return null;
  if (typeof ex === 'string') {
    const match = ex.match(/\[JPN\]([\s\S]*?)\[JPN_KANA\]([\s\S]*?)\[ROMAJI\]([\s\S]*?)\[ENG\]([\s\S]*)/);
    if (match) {
      return { jp: match[1].trim(), en: match[4].trim() };
    }
    return { jp: ex.trim(), en: '' };
  }
  if (typeof ex === 'object') {
    const jp = String(ex.japanese || ex.jp || ex.sentence || '').trim();
    const en = String(ex.english || ex.en || ex.translation || ex.meaning || '').trim();
    if (jp) return { jp, en };
  }
  return null;
}

const FlashcardViewer = () => {
  const { level, type, chunkIndex } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const [cards, setCards] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSRSMode, setIsSRSMode] = useState(true);

  // Study controls
  const [hideReadingOnFront, setHideReadingOnFront] = useState(true);
  const [isReversed, setIsReversed] = useState(false);
  const [autoAudio, setAutoAudio] = useState(false);
  const [aiVisualsEnabled, setAiVisualsEnabled] = useState(true);
  const [cardVisuals, setCardVisuals] = useState({}); // { [cardId]: dataUrl }
  const [cardAiSentences, setCardAiSentences] = useState({}); // { [cardId]: { jp, kana, en } }
  const [loadingVisualIds, setLoadingVisualIds] = useState({}); // { [cardId]: true }
  const [visualErrors, setVisualErrors] = useState({}); // { [cardId]: string }
  const [streak, setStreak] = useState(0);
  const [undoStack, setUndoStack] = useState([]);
  const [missedIds, setMissedIds] = useState([]);
  const [strokeReplayKey, setStrokeReplayKey] = useState(0);

  // Session review counters
  const [sessionRatings, setSessionRatings] = useState({
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  });
  const [isSessionComplete, setIsSessionComplete] = useState(false);
  const [coveredInSession, setCoveredInSession] = useState(new Set());
  const historyDocRef = useRef(null);
  const totalCountRef = useRef(0);
  const touchStartX = useRef(null);
  const visualFetchedRef = useRef(new Set());
  const visualInFlightRef = useRef(new Set());

  const studyingMascot = `${import.meta.env.BASE_URL}images/mascots/shiba_studying_3d.jpg`;
  const victoryMascot = `${import.meta.env.BASE_URL}images/mascots/shiba_victory_3d.jpg`;

  // Fetch words & user SRS cards
  useEffect(() => {
    if (!currentUser) return;

    const collectionType = type || 'vocabulary_list';
    const displayLevel = (level || 'N5').toUpperCase();
    const isKanji = collectionType.toLowerCase().includes('kanji');
    const isGrammar = collectionType.toLowerCase().includes('grammar');
    const category = isKanji ? 'kanji' : isGrammar ? 'grammar' : 'vocabulary';

    const quizId = `${level}-${collectionType}-${chunkIndex}`;
    historyDocRef.current = doc(db, 'users', currentUser.uid, 'quizHistory', quizId);

    const fetchFlashcardData = async () => {
      setIsLoading(true);
      try {
        let fetchedItems = [];

        // 1. First try JLPT-matome based on category (preserve exact orderIndex so List 1 matches Kanji/Vocab/Grammar pages)
        try {
          const matomeSubcol = isKanji ? 'kanjilist' : isGrammar ? 'grammarlist' : 'vocablist';
          const matomeQuery = query(collection(db, 'JLPT-matome', displayLevel, matomeSubcol));
          const matomeSnap = await getDocs(matomeQuery);
          matomeSnap.forEach((docSnap) => {
            fetchedItems.push({ id: docSnap.id, ...docSnap.data() });
          });
          fetchedItems.sort((a, b) => {
            const idxA = typeof a.orderIndex === 'number' ? a.orderIndex : Number.MAX_SAFE_INTEGER;
            const idxB = typeof b.orderIndex === 'number' ? b.orderIndex : Number.MAX_SAFE_INTEGER;
            return idxA - idxB;
          });
        } catch (e) {
          console.warn('Could not fetch from JLPT-matome:', e);
        }

        // 2. Fallback to jlpt/{level}/{collectionType}/full-list
        if (fetchedItems.length === 0) {
          try {
            const listDocRef = doc(db, 'jlpt', level, collectionType, 'full-list');
            const listDocSnap = await getDoc(listDocRef);
            if (listDocSnap.exists()) {
              const data = listDocSnap.data();
              fetchedItems = data.words || data.kanji || data.grammar || data.items || [];
            }
          } catch (e) {
            console.warn('Could not fetch from jlpt full-list:', e);
          }
        }

        // 3. Robust fallback to local pre-extracted Anki/Tango JSON data
        if (fetchedItems.length === 0) {
          try {
            let fallbackPath = '';
            if (isGrammar) {
              fallbackPath = getAssetUrl('anki_decks/shin_kanzen_n3_grammar_data.json');
            } else if (isKanji) {
              fallbackPath = getAssetUrl('anki_decks/ankidrone_essentials_data.json');
            } else {
              fallbackPath =
                displayLevel === 'N3'
                  ? getAssetUrl('anki_decks/shin_kanzen_n3_vocab_data.json')
                  : getAssetUrl('anki_decks/ankidrone_essentials_data.json');
            }

            const res = await fetch(fallbackPath);
            if (res.ok) {
              const data = await res.json();
              const raw = data.cards || [];
              const filtered = raw.filter(
                (c) => !c.level || c.level === displayLevel || c.tags?.includes(displayLevel)
              );
              const pool = filtered.length > 0 ? filtered : raw;

              if (isGrammar) {
                fetchedItems = pool
                  .map((c) => ({
                    title: c.expression || c.grammar || '',
                    meaning: c.meaning || '',
                    how_to_use: c.structure || c.reading || '',
                    definition: c.meaning || '',
                  }))
                  .filter((g) => g.title);
              } else if (isKanji) {
                fetchedItems = pool
                  .map((c) => ({
                    kanji: c.expression || c.vocabKanji || '',
                    onyomi: c.reading || '',
                    kunyomi: '',
                    meaning: c.meaning || c.vocabDef || '',
                  }))
                  .filter((k) => k.kanji);
              } else {
                fetchedItems = pool
                  .map((c) => ({
                    japanese: c.expression || c.vocabKanji || '',
                    hiragana: c.furigana || c.vocabFurigana || '',
                    english: c.meaning || c.vocabDef || '',
                    romaji: '',
                  }))
                  .filter((w) => w.japanese || w.english);
              }
            }
          } catch (e) {
            console.warn('Fallback fetch failed:', e);
          }
        }

        // For Kanji decks, expand each Kanji's compound words so 1 flashcard = 1 compound word (熟語)
        let sourceItems = fetchedItems;
        if (isKanji) {
          const seenCompounds = new Set();
          const compoundCards = [];
          for (const item of fetchedItems) {
            const compounds = parseCompoundsList(item.wordExamples || item.words || [], 12);
            if (compounds.length > 0) {
              for (const comp of compounds) {
                const key = comp.jp.normalize('NFKC');
                if (seenCompounds.has(key)) continue;
                seenCompounds.add(key);
                compoundCards.push({
                  ...item,
                  compoundJp: comp.jp,
                  compoundKana: comp.kana,
                  compoundEn: comp.en,
                });
              }
            } else if (item.kanji || item.character) {
              const single = String(item.kanji || item.character);
              if (!seenCompounds.has(single)) {
                seenCompounds.add(single);
                compoundCards.push(item);
              }
            }
          }
          sourceItems = compoundCards;
        }

        const index = parseInt(chunkIndex || '0', 10);
        const CHUNK_SIZE = 50;
        const start = index * CHUNK_SIZE;
        const end = start + CHUNK_SIZE;
        const chunkItems = sourceItems.slice(start, end);
        totalCountRef.current = chunkItems.length;

        // Fetch existing SRS states from Firestore
        const userSrsRef = collection(db, 'users', currentUser.uid, 'srsCards');
        const userSrsSnap = await getDocs(userSrsRef);
        const srsMap = new Map();
        userSrsSnap.forEach((d) => {
          srsMap.set(d.id, d.data());
        });

        const mappedCards = chunkItems.map((item, idx) => {
          let cardId = '';
          let front = '';
          let hiragana = '';
          let back_meaning = '';
          let back_romaji = '';
          let subtext = null;
          let extraInfo = {};

          if (isKanji) {
            const targetWord = item.compoundJp || item.kanji || item.character || '';
            const kanjiChars = Array.from(targetWord)
              .filter((ch) => /[\u4e00-\u9faf\u3400-\u4dbf]/.test(ch))
              .slice(0, 3);

            cardId = `kanji-${displayLevel}-${targetWord || item.id || idx}`;
            front = targetWord;
            hiragana = item.compoundKana || '';
            back_meaning = item.compoundEn || item.meaning || item.english || '';
            extraInfo = {
              parentKanji: item.kanji || item.character || '',
              kanjiDrawingSetupCode: item.kanjiDrawingSetupCode || '',
              kanjiChars: kanjiChars.length > 0 ? kanjiChars : Array.from(targetWord).slice(0, 2),
              examples: [],
            };
          } else if (isGrammar) {
            cardId = `grammar-${displayLevel}-${item.title || item.grammar || item.id || idx}`;
            front = item.title || item.grammar || '';
            hiragana = item.how_to_use ? `接続: ${item.how_to_use}` : '';
            back_meaning = item.meaning || item.definition || '';
            extraInfo = {
              formation: item.how_to_use || '',
              definition: item.definition || '',
              examples: item.examples || [],
            };
          } else {
            cardId = `vocab-${displayLevel}-${item.japanese || item.word || item.id || idx}`;
            front = item.japanese || item.word || '';
            hiragana = item.hiragana || item.reading || '';
            back_meaning = item.english || item.meaning || '';
            back_romaji = item.romaji || '';
            subtext = item.furigana || null;
            extraInfo = {
              examples: item.examples || (item.example ? [item.example] : []),
            };
          }

          const existingSrs = srsMap.get(cardId);
          const fsrsCard = existingSrs ? hydrateCard(existingSrs) : createEmptyCard();

          return {
            id: cardId,
            level: displayLevel,
            category,
            front,
            hiragana,
            back_meaning,
            back_romaji,
            subtext,
            ...extraInfo,
            fsrsCard,
            lastRating: existingSrs?.lastRating || null,
          };
        });

        if (searchParams.get('mode') === 'srs') {
          const now = new Date();
          mappedCards.sort((a, b) => {
            const dueA = new Date(a.fsrsCard.due || 0) <= now ? 0 : 1;
            const dueB = new Date(b.fsrsCard.due || 0) <= now ? 0 : 1;
            return dueA - dueB;
          });
        }

        setCards(mappedCards);
        setCurrentIndex(0);
        setIsFlipped(false);
        setIsSessionComplete(false);
        setStreak(0);
        setUndoStack([]);
        setMissedIds([]);
      } catch (error) {
        console.error('Error fetching flashcard data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchFlashcardData();

    return () => {
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, [level, type, chunkIndex, currentUser, searchParams]);

  // Keep Kanji strokes drawing continuously while the card is flipped
  useEffect(() => {
    const card = cards[currentIndex];
    if (!isFlipped || card?.category !== 'kanji') return undefined;
    const timer = setInterval(() => {
      setStrokeReplayKey((k) => k + 1);
    }, 6000);
    return () => clearInterval(timer);
  }, [isFlipped, currentIndex, cards]);

  // Auto-play audio when enabled
  useEffect(() => {
    if (!autoAudio || isLoading || isSessionComplete) return;
    const card = cards[currentIndex];
    if (!card) return;
    if ((!isReversed && !isFlipped) || (isReversed && isFlipped)) {
      speak(card.front, 'ja-JP');
    }
  }, [autoAudio, currentIndex, isFlipped, isReversed, isLoading, isSessionComplete, cards]);

  // Strict on-demand loader: NEVER calls Gemini API until the user actually flips/opens this card in the UI
  useEffect(() => {
    if (!aiVisualsEnabled || !isFlipped || !currentUser || isLoading || isSessionComplete || cards.length === 0) {
      return undefined;
    }

    const card = cards[currentIndex];
    if (!card?.id || !card.front || !card.back_meaning) return undefined;
    if (visualFetchedRef.current.has(card.id) || visualInFlightRef.current.has(card.id)) return undefined;

    const controller = new AbortController();
    let cancelled = false;
    const endpoint = getCardVisualEndpoint();

    const ensureVisualForOpenedCard = async () => {
      visualInFlightRef.current.add(card.id);
      const docRef = doc(db, 'users', currentUser.uid, 'flashcardVisuals', safeVisualDocId(card.id));

      try {
        // 1. Check Firestore cache first ($0 API cost if already saved!)
        const snap = await getDoc(docRef);
        if (cancelled) return;
        if (snap.exists() && snap.data()?.imageDataUrl) {
          const cachedData = snap.data();
          visualFetchedRef.current.add(card.id);
          setCardVisuals((prev) => ({ ...prev, [card.id]: cachedData.imageDataUrl }));
          if (cachedData.exampleSentence?.jp) {
            setCardAiSentences((prev) => ({ ...prev, [card.id]: cachedData.exampleSentence }));
          }
          return;
        }

        // 2. Generate ONLY for this opened card via hidden-key proxy
        if (!endpoint) return;
        setLoadingVisualIds((prev) => ({ ...prev, [card.id]: true }));
        setVisualErrors((prev) => {
          if (!prev[card.id]) return prev;
          const next = { ...prev };
          delete next[card.id];
          return next;
        });

        const idToken = await currentUser.getIdToken();
        if (cancelled) return;

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            word: card.front,
            reading: card.hiragana || '',
            meaning: card.back_meaning,
            category: card.category || 'vocabulary',
            level: card.level || 'N3',
          }),
          signal: controller.signal,
        });

        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok) {
          visualFetchedRef.current.add(card.id);
          const rawErr = String(data?.error || '');
          const isSpendCap =
            res.status === 429 ||
            /spend\s*cap|quota|resource_exhausted|429/i.test(rawErr);
          setVisualErrors((prev) => ({
            ...prev,
            [card.id]: isSpendCap
              ? 'API limit exceeded (AI Studio monthly spend cap reached).'
              : rawErr || `AI visual unavailable (HTTP ${res.status})`,
          }));
          return;
        }
        if (!data?.imageBase64) return;

        // 3. Compress to ~60KB 640x640 JPEG so Split-Screen art stays crisp and fits easily in Firestore
        const compressedUrl = await compressBase64ToJpeg(data.mimeType, data.imageBase64, 640);
        if (cancelled) return;

        visualFetchedRef.current.add(card.id);
        setCardVisuals((prev) => ({ ...prev, [card.id]: compressedUrl }));
        if (data.exampleSentence?.jp) {
          setCardAiSentences((prev) => ({ ...prev, [card.id]: data.exampleSentence }));
        }

        // 4. Persist immediately to Firestore so re-encountering this card never spends API credit again
        await setDoc(docRef, {
          cardId: card.id,
          word: card.front,
          meaning: card.back_meaning,
          level: card.level || '',
          category: card.category || 'vocabulary',
          imageDataUrl: compressedUrl,
          exampleSentence: data.exampleSentence || null,
          createdAtIso: new Date().toISOString(),
        });
      } catch (err) {
        if (err?.name !== 'AbortError') {
          console.warn('Card visual load/generate skipped:', err?.message);
          if (!cancelled) {
            visualFetchedRef.current.add(card.id);
            setVisualErrors((prev) => ({ ...prev, [card.id]: err?.message || 'Could not generate visual.' }));
          }
        }
      } finally {
        visualInFlightRef.current.delete(card.id);
        if (!cancelled) {
          setLoadingVisualIds((prev) => {
            if (!prev[card.id]) return prev;
            const next = { ...prev };
            delete next[card.id];
            return next;
          });
        }
      }
    };

    ensureVisualForOpenedCard();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [aiVisualsEnabled, isFlipped, currentUser, isLoading, isSessionComplete, cards, currentIndex]);

  const updateProgressInDB = useCallback(async (newCoveredSet) => {
    if (!historyDocRef.current) return;
    try {
      await setDoc(
        historyDocRef.current,
        {
          coveredCount: newCoveredSet.size,
          totalCount: totalCountRef.current,
          status: newCoveredSet.size === totalCountRef.current ? 'mastered' : 'incomplete',
          timestamp: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (error) {
      console.error('Failed to update progress:', error);
    }
  }, []);

  const handleFlip = useCallback(() => {
    setIsFlipped((prev) => !prev);
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }

    const currentCard = cards[currentIndex];
    if (currentCard && !coveredInSession.has(currentCard.id)) {
      const newCoveredSet = new Set(coveredInSession).add(currentCard.id);
      setCoveredInSession(newCoveredSet);
      updateProgressInDB(newCoveredSet);
    }
  }, [cards, currentIndex, coveredInSession, updateProgressInDB]);

  const handleNext = useCallback(() => {
    setIsFlipped(false);
    if (window.speechSynthesis) window.speechSynthesis.cancel();

    if (currentIndex + 1 >= cards.length) {
      setIsSessionComplete(true);
    } else {
      setTimeout(() => {
        setCurrentIndex((prev) => prev + 1);
      }, 120);
    }
  }, [currentIndex, cards.length]);

  const handlePrev = useCallback(() => {
    setIsFlipped(false);
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    setTimeout(() => {
      setCurrentIndex((prev) => (prev - 1 + cards.length) % cards.length);
    }, 120);
  }, [cards.length]);

  const handleRating = useCallback(
    async (rating) => {
      const currentCard = cards[currentIndex];
      if (!currentCard || !currentUser) return;

      // Save snapshot for Undo (Z)
      setUndoStack((prev) => [
        ...prev.slice(-9),
        {
          index: currentIndex,
          prevFsrsCard: currentCard.fsrsCard,
          prevLastRating: currentCard.lastRating,
          prevRatings: { ...sessionRatings },
          prevStreak: streak,
          prevMissedIds: [...missedIds],
        },
      ]);

      const now = new Date();
      const result = applyReview(currentCard.fsrsCard, rating, now);

      setSessionRatings((prev) => {
        if (rating === Rating.Again) return { ...prev, again: prev.again + 1 };
        if (rating === Rating.Hard) return { ...prev, hard: prev.hard + 1 };
        if (rating === Rating.Good) return { ...prev, good: prev.good + 1 };
        if (rating === Rating.Easy) return { ...prev, easy: prev.easy + 1 };
        return prev;
      });

      if (rating === Rating.Again) {
        setStreak(0);
        setMissedIds((prev) => (prev.includes(currentCard.id) ? prev : [...prev, currentCard.id]));
      } else {
        setStreak((s) => s + 1);
      }

      const updatedCards = [...cards];
      updatedCards[currentIndex] = {
        ...currentCard,
        fsrsCard: result.card,
        lastRating: rating,
      };
      setCards(updatedCards);

      saveCardReviewToDB(
        db,
        currentUser.uid,
        currentCard.id,
        {
          level: currentCard.level,
          category: currentCard.category,
          front: currentCard.front,
          back: currentCard.back_meaning,
          hiragana: currentCard.hiragana,
          romaji: currentCard.back_romaji,
        },
        result
      ).catch((e) => console.warn('Failed to save SRS review:', e));

      const newCoveredSet = new Set(coveredInSession).add(currentCard.id);
      setCoveredInSession(newCoveredSet);
      updateProgressInDB(newCoveredSet);

      handleNext();
    },
    [cards, currentIndex, currentUser, sessionRatings, streak, missedIds, coveredInSession, updateProgressInDB, handleNext]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setCards((prev) => {
      const next = [...prev];
      if (next[last.index]) {
        next[last.index] = {
          ...next[last.index],
          fsrsCard: last.prevFsrsCard,
          lastRating: last.prevLastRating,
        };
      }
      return next;
    });
    setSessionRatings(last.prevRatings);
    setStreak(last.prevStreak);
    setMissedIds(last.prevMissedIds);
    setIsSessionComplete(false);
    setCurrentIndex(last.index);
    setIsFlipped(true);
  }, [undoStack]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleFlip();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        if (cards[currentIndex]) {
          speak(cards[currentIndex].front, 'ja-JP');
        }
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        handleUndo();
      } else if (isFlipped && isSRSMode) {
        if (e.key === '1') {
          e.preventDefault();
          handleRating(Rating.Again);
        } else if (e.key === '2') {
          e.preventDefault();
          handleRating(Rating.Hard);
        } else if (e.key === '3') {
          e.preventDefault();
          handleRating(Rating.Good);
        } else if (e.key === '4') {
          e.preventDefault();
          handleRating(Rating.Easy);
        }
      } else if (!isSRSMode) {
        if (e.key === 'ArrowRight') handleNext();
        if (e.key === 'ArrowLeft') handlePrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleFlip, handleNext, handlePrev, handleRating, handleUndo, isFlipped, isSRSMode, currentIndex, cards]);

  // Mobile swipe left (Again) / right (Good) when flipped
  const onTouchStart = (e) => {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };
  const onTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const deltaX = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(deltaX) < 60) return;

    if (isSRSMode && isFlipped) {
      if (deltaX < 0) handleRating(Rating.Again);
      else handleRating(Rating.Good);
    } else if (!isSRSMode) {
      if (deltaX < 0) handleNext();
      else handlePrev();
    }
  };

  if (isLoading) return <LoadingSpinner />;

  if (cards.length === 0) {
    return (
      <div className="min-h-[80vh] bg-background flex flex-col items-center justify-center p-4">
        <div className="quest-card bg-card border-border p-8 max-w-md w-full text-center space-y-4">
          <div className="w-24 h-24 mx-auto rounded-3xl overflow-hidden border-2 border-border bg-[#FFFDF8]">
            <img src={studyingMascot} alt="Shiba Sensei" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-2xl font-black text-foreground">No Flashcards Found</h1>
          <p className="text-sm text-muted-foreground">This deck is currently empty or loading failed.</p>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-full btn-quest btn-quest-emerald py-3 text-sm"
          >
            ← Go Back
          </button>
        </div>
      </div>
    );
  }

  // Victory Session Completion Screen
  if (isSessionComplete) {
    const totalRated = sessionRatings.again + sessionRatings.hard + sessionRatings.good + sessionRatings.easy;
    const recalledCount = sessionRatings.hard + sessionRatings.good + sessionRatings.easy;
    const retentionRate = totalRated > 0 ? ((recalledCount / totalRated) * 100).toFixed(0) : '100';
    const xpEarned = recalledCount * 10 + sessionRatings.easy * 5;
    const missedCardsList = cards.filter((c) => missedIds.includes(c.id));

    return (
      <div className="min-h-[82vh] bg-background py-8 px-4 flex items-center justify-center">
        <div className="max-w-md w-full quest-card bg-card border-emerald-400/60 dark:border-emerald-500/40 p-6 sm:p-8 text-center space-y-5 shadow-xl">
          <div className="w-32 h-32 mx-auto rounded-3xl overflow-hidden border-4 border-amber-300 dark:border-amber-500/50 shadow-md bg-[#FFFDF8]">
            <img src={victoryMascot} alt="Shiba Sensei Victory" className="w-full h-full object-cover" />
          </div>

          <div>
            <span className="inline-block px-3 py-1 rounded-full bg-amber-400/20 text-amber-800 dark:text-amber-300 text-xs font-black mb-2">
              ⭐ +{xpEarned} XP Earned
            </span>
            <h2 className="text-2xl font-black text-foreground">Session Complete!</h2>
            <p className="text-xs sm:text-sm text-muted-foreground font-medium mt-1">
              All {cards.length} cards scheduled with FSRS memory optimization.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-sky-500/10 border-2 border-sky-400/40">
              <div className="text-[11px] text-sky-700 dark:text-sky-300 font-black uppercase">Retention</div>
              <div className="text-2xl font-black text-sky-700 dark:text-sky-300">{retentionRate}%</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border-2 border-emerald-400/40">
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-black uppercase">Recalled</div>
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300">{recalledCount}</div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 text-xs">
            <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-400/30">
              <div className="font-black text-rose-600 dark:text-rose-400">{sessionRatings.again}</div>
              <div className="text-[10px] font-bold text-muted-foreground">Again</div>
            </div>
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-400/30">
              <div className="font-black text-amber-600 dark:text-amber-400">{sessionRatings.hard}</div>
              <div className="text-[10px] font-bold text-muted-foreground">Hard</div>
            </div>
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-400/30">
              <div className="font-black text-emerald-600 dark:text-emerald-400">{sessionRatings.good}</div>
              <div className="text-[10px] font-bold text-muted-foreground">Good</div>
            </div>
            <div className="p-2 rounded-xl bg-sky-500/10 border border-sky-400/30">
              <div className="font-black text-sky-600 dark:text-sky-400">{sessionRatings.easy}</div>
              <div className="text-[10px] font-bold text-muted-foreground">Easy</div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            {missedCardsList.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCards(missedCardsList);
                  setMissedIds([]);
                  setCurrentIndex(0);
                  setIsFlipped(false);
                  setIsSessionComplete(false);
                  setSessionRatings({ again: 0, hard: 0, good: 0, easy: 0 });
                }}
                className="w-full btn-quest btn-quest-coral py-3 text-sm"
              >
                🔁 Practice {missedCardsList.length} Missed Card{missedCardsList.length > 1 ? 's' : ''} Again
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/srs-review')}
              className="w-full btn-quest btn-quest-emerald py-3 text-sm"
            >
              Go to SRS Hub →
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSessionComplete(false);
                setCurrentIndex(0);
                setIsFlipped(false);
                setSessionRatings({ again: 0, hard: 0, good: 0, easy: 0 });
              }}
              className="w-full btn-quest btn-quest-white py-2.5 text-xs"
            >
              Review Full Deck Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentCard = cards[currentIndex];
  const previews = currentCard ? getSchedulingPreviews(currentCard.fsrsCard) : null;
  const progressPercent = ((currentIndex + 1) / cards.length) * 100;
  const firstExample = cardAiSentences[currentCard?.id] || parseFirstExample(currentCard?.examples);

  return (
    <div className="w-full max-w-4xl mx-auto py-3 px-4 flex flex-col items-center select-none text-foreground space-y-3">
      <style>{`@keyframes livingCardZoom { 0% { transform: scale(1) translate3d(0,0,0); } 100% { transform: scale(1.07) translate3d(-1.5%,-1%,0); } }`}</style>
      {/* Top Bar */}
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const listPath =
                type === 'kanji_list'
                  ? `/levels/${level || 'n5'}/kanji-list`
                  : type === 'grammar_list'
                  ? `/levels/${level || 'n5'}/grammar-list`
                  : `/levels/${level || 'n5'}/vocabulary-list`;
              navigate(listPath);
            }}
            className="btn-quest btn-quest-white px-3 py-1.5 text-xs"
          >
            ← Back
          </button>

          <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-black">
            {currentCard?.level}
          </span>

          {/* Quick 2-list switcher for current level: Vocabulary List <-> Kanji List */}
          <div className="inline-flex rounded-xl bg-card border border-border p-0.5 text-[11px] font-extrabold">
            <button
              type="button"
              onClick={() => navigate(`/flashcards/${(level || 'n5').toLowerCase()}/vocabulary_list/0?mode=srs`)}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                currentCard?.category !== 'kanji'
                  ? 'bg-emerald-500 text-white shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              📖 Vocab
            </button>
            <button
              type="button"
              onClick={() => navigate(`/flashcards/${(level || 'n5').toLowerCase()}/kanji_list/0?mode=srs`)}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                currentCard?.category === 'kanji'
                  ? 'bg-emerald-500 text-white shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              🈶 Kanji
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {streak > 0 && (
            <span className="px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-xs font-black">
              🔥 {streak} Streak
            </span>
          )}
          <button
            type="button"
            onClick={() => setIsSRSMode((m) => !m)}
            className={`px-3 py-1.5 text-xs font-black rounded-xl border-2 transition-all cursor-pointer ${
              isSRSMode
                ? 'bg-emerald-500 text-white border-emerald-600 shadow-xs'
                : 'bg-card text-foreground border-border'
            }`}
          >
            {isSRSMode ? '⚡ FSRS Mode' : '🔄 Flip Mode'}
          </button>
        </div>
      </div>

      {/* Study Control Toggle Pills */}
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHideReadingOnFront((v) => !v)}
            className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border-2 transition-all cursor-pointer ${
              hideReadingOnFront
                ? 'bg-sky-500/15 border-sky-400 text-sky-800 dark:text-sky-200'
                : 'bg-card border-border text-muted-foreground'
            }`}
          >
            🙈 {hideReadingOnFront ? 'Reading Hidden' : 'Show Reading'}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsReversed((v) => !v);
              setIsFlipped(false);
            }}
            className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border-2 transition-all cursor-pointer ${
              isReversed
                ? 'bg-violet-500/15 border-violet-400 text-violet-800 dark:text-violet-200'
                : 'bg-card border-border text-muted-foreground'
            }`}
          >
            🔁 {isReversed ? 'EN → JP' : 'JP → EN'}
          </button>

          <button
            type="button"
            onClick={() => setAutoAudio((v) => !v)}
            className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border-2 transition-all cursor-pointer ${
              autoAudio
                ? 'bg-emerald-500/15 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                : 'bg-card border-border text-muted-foreground'
            }`}
          >
            🔊 Auto-Audio
          </button>

          <button
            type="button"
            onClick={() => setAiVisualsEnabled((v) => !v)}
            className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border-2 transition-all cursor-pointer ${
              aiVisualsEnabled
                ? 'bg-amber-500/15 border-amber-400 text-amber-800 dark:text-amber-200'
                : 'bg-card border-border text-muted-foreground'
            }`}
            title="Generates situation visuals for current + next 2 cards and caches them in Firestore"
          >
            🎨 {aiVisualsEnabled ? 'AI Visuals ON' : 'AI Visuals OFF'}
          </button>
        </div>

        <button
          type="button"
          onClick={handleUndo}
          disabled={undoStack.length === 0}
          className="px-2.5 py-1 rounded-xl text-[11px] font-extrabold border-2 border-border bg-card text-foreground hover:border-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
          title="Undo last rating (Hotkey: Z)"
        >
          ↩ Undo
        </button>
      </div>

      {/* Gradient Progress Bar */}
      <div className="w-full space-y-1">
        <div className="flex items-center justify-between text-xs font-extrabold text-muted-foreground px-0.5">
          <span>
            List {parseInt(chunkIndex || '0', 10) + 1}
          </span>
          <span className="font-mono text-foreground">
            Card {currentIndex + 1} / {cards.length}
          </span>
        </div>
        <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden border border-border">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Interactive 3D Flip Flashcard with 3D Shiba Sensei Inside */}
      <div
        className="w-full [perspective:1200px]"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div
          onClick={handleFlip}
          className="w-full grid [grid-template-areas:'stack'] cursor-pointer relative select-none transition-transform duration-500 ease-out [transform-style:preserve-3d]"
          style={{
            transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
          }}
        >
          {/* FRONT FACE */}
          <div className="[grid-area:stack] w-full min-h-[360px] sm:min-h-[390px] quest-card bg-card border-border p-5 sm:p-7 shadow-xl flex flex-col justify-between relative overflow-hidden [backface-visibility:hidden] [transform:rotateY(0deg)] hover:border-emerald-400/70 transition-colors">
            {/* Top Row */}
            <div className="flex items-center justify-between w-full relative z-10">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-[11px] font-black uppercase">
                  {currentCard?.level}
                </span>
                <span className="text-[11px] font-extrabold text-muted-foreground uppercase tracking-wide">
                  {isReversed ? 'Recall Japanese' : 'Front'}
                </span>
              </div>
              {!isReversed && (
                <SpeakerIcon
                  onClick={(e) => {
                    e.stopPropagation();
                    speak(currentCard?.front, 'ja-JP');
                  }}
                />
              )}
            </div>

            {/* Center Prompt */}
            <div className="text-center my-auto py-4 space-y-3 relative z-10 px-2">
              {isReversed ? (
                <div className="space-y-2">
                  <div className="text-2xl sm:text-4xl font-black text-foreground leading-snug">
                    {currentCard?.back_meaning}
                  </div>
                  {currentCard?.formation && (
                    <div className="inline-block px-3 py-1 bg-amber-500/15 border border-amber-400/40 rounded-xl text-xs font-bold text-amber-800 dark:text-amber-300">
                      {currentCard.formation}
                    </div>
                  )}
                </div>
              ) : currentCard?.category === 'kanji' ? (
                <div className="space-y-2">
                  <div className="text-5xl sm:text-7xl font-black tracking-tight text-foreground japanese-text">
                    {currentCard?.front}
                  </div>
                  {!hideReadingOnFront && currentCard?.hiragana && (
                    <div className="text-base sm:text-lg font-bold text-muted-foreground japanese-text">
                      {currentCard.hiragana}
                    </div>
                  )}
                </div>
              ) : currentCard?.category === 'grammar' ? (
                <div className="space-y-3">
                  <div className="text-2xl sm:text-4xl font-black tracking-tight text-foreground japanese-text leading-tight">
                    {currentCard?.front}
                  </div>
                  {currentCard?.formation && (
                    <div className="inline-block px-3 py-1 bg-amber-500/15 border border-amber-400/40 rounded-xl text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-300">
                      {currentCard.formation}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-4xl sm:text-6xl font-black tracking-tight text-foreground japanese-text">
                    {currentCard?.front}
                  </div>
                  {!hideReadingOnFront && currentCard?.hiragana && currentCard.hiragana !== currentCard.front && (
                    <div className="text-base sm:text-lg font-bold text-muted-foreground japanese-text">
                      {currentCard.hiragana}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Flip Cue */}
            <div className="text-center relative z-10 pr-16 sm:pr-0">
              <span className="inline-block px-3 py-1 rounded-full bg-background border border-border text-[11px] font-bold text-muted-foreground">
                Tap card or press Space to flip
              </span>
            </div>
          </div>

          {/* BACK FACE — Split-Card Layout: full-bleed unobstructed visual on left (top on mobile) + crisp text panel on right */}
          <div className="[grid-area:stack] w-full min-h-[390px] sm:min-h-[420px] quest-card bg-card border-emerald-400/70 dark:border-emerald-500/50 shadow-xl overflow-hidden relative [backface-visibility:hidden] [transform:rotateY(180deg)] grid grid-cols-1 sm:grid-cols-12">
            {/* LEFT / TOP PANEL: Full-bleed unobstructed AI situation visual (ZERO text overlap!) */}
            {aiVisualsEnabled && (
              <div className="sm:col-span-5 relative min-h-[220px] sm:min-h-full bg-[#FFFDF8] dark:bg-slate-900 border-b sm:border-b-0 sm:border-r border-border flex items-center justify-center overflow-hidden">
                {cardVisuals[currentCard?.id] ? (
                  <img
                    src={cardVisuals[currentCard.id]}
                    alt={`Visual mnemonic for ${currentCard.back_meaning}`}
                    className="w-full h-full object-cover motion-safe:animate-[livingCardZoom_14s_ease-in-out_infinite_alternate]"
                  />
                ) : visualErrors[currentCard?.id] ? (
                  <div className="flex flex-col items-center justify-center gap-2.5 p-5 text-center">
                    <span className="text-3xl" aria-hidden="true">⚠️</span>
                    <div className="text-xs font-black text-rose-600 dark:text-rose-400">
                      AI Generation Limit Reached
                    </div>
                    <p className="text-[11px] font-semibold text-muted-foreground leading-snug max-w-[230px]">
                      {visualErrors[currentCard.id]}
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        visualFetchedRef.current.delete(currentCard.id);
                        setVisualErrors((prev) => {
                          const next = { ...prev };
                          delete next[currentCard.id];
                          return next;
                        });
                        setIsFlipped(false);
                        setTimeout(() => setIsFlipped(true), 60);
                      }}
                      className="px-3 py-1 rounded-xl bg-card border border-border hover:border-emerald-400 text-[11px] font-extrabold text-foreground cursor-pointer transition-colors"
                    >
                      ↻ Retry
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-2 p-6 text-center animate-pulse">
                    <span className="text-3xl">🎨</span>
                    <span className="text-xs font-extrabold text-muted-foreground">
                      {loadingVisualIds[currentCard?.id] ? 'Painting visual scene…' : 'Loading visual scene…'}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* RIGHT / BOTTOM PANEL: Crisp Japanese word, meaning, Kanji strokes & example sentence */}
            <div
              className={`${
                aiVisualsEnabled ? 'sm:col-span-7' : 'sm:col-span-12'
              } p-5 sm:p-7 flex flex-col justify-between`}
            >
              {/* Top Row */}
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-[11px] font-black uppercase">
                    {currentCard?.level}
                  </span>
                  <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">
                    Answer
                  </span>
                </div>
                <SpeakerIcon
                  onClick={(e) => {
                    e.stopPropagation();
                    speak(currentCard?.front, 'ja-JP');
                  }}
                />
              </div>

              {/* Back Content */}
              <div className="my-auto py-3 space-y-3 text-center">
                <div className="space-y-1.5">
                  {(currentCard?.category === 'vocabulary' || currentCard?.category === 'kanji') && currentCard?.hiragana && (
                    <div className="text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400 japanese-text">
                      {currentCard.hiragana}
                    </div>
                  )}
                  <div className="text-2xl sm:text-3xl font-black text-foreground japanese-text">
                    {currentCard?.front}
                  </div>
                  <div className="text-lg sm:text-xl font-extrabold text-emerald-700 dark:text-emerald-300">
                    {currentCard?.back_meaning}
                  </div>

                  {/* Continuous auto-drawing Kanji Stroke Order for EVERY Kanji in the compound */}
                  {currentCard?.category === 'kanji' && isFlipped && (
                    <div className="pt-2">
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        {(currentCard.kanjiChars || [currentCard.front]).map((kChar, kIdx) => (
                          <div
                            key={`${kChar}-${kIdx}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setStrokeReplayKey((k) => k + 1);
                            }}
                            title={`Tap to replay stroke order for ${kChar}`}
                            className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-[#FFFDF8] border-2 border-emerald-400/50 p-2 shadow-xs shrink-0 relative cursor-pointer"
                          >
                            <KanjiStrokeAnimator
                              char={kChar}
                              fallbackSvg={kChar === currentCard.parentKanji ? currentCard.kanjiDrawingSetupCode : ''}
                              replayKey={strokeReplayKey}
                            />
                            <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black whitespace-nowrap">
                              {kChar} · ↻
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Grammar extra definition & formation */}
                  {currentCard?.category === 'grammar' && (
                    <div className="space-y-1.5 pt-1">
                      {currentCard?.definition && currentCard.definition !== currentCard.back_meaning && (
                        <p className="text-xs text-muted-foreground font-medium max-w-md mx-auto">
                          {currentCard.definition}
                        </p>
                      )}
                      {currentCard?.formation && (
                        <div className="inline-block px-2.5 py-0.5 bg-amber-500/15 border border-amber-400/40 rounded-lg text-xs font-bold text-amber-800 dark:text-amber-300">
                          {currentCard.formation}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Vocab romaji */}
                  {currentCard?.category === 'vocabulary' && currentCard?.back_romaji && (
                    <div className="text-xs font-semibold italic text-muted-foreground">
                      [{currentCard.back_romaji}]
                    </div>
                  )}
                </div>

                {/* Example Sentence Box with Audio (for Vocab / Grammar) */}
                {firstExample && (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      speak(firstExample.jp, 'ja-JP');
                    }}
                    className="mt-2 p-3 rounded-2xl bg-background border border-border text-left flex items-center justify-between gap-3 hover:border-emerald-400/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-foreground japanese-text break-words">
                        {firstExample.jp}
                      </div>
                      {firstExample.en && (
                        <div className="text-[11px] sm:text-xs text-muted-foreground font-medium mt-0.5">
                          {firstExample.en}
                        </div>
                      )}
                    </div>
                    <SpeakerIcon
                      size="sm"
                      label="Play example sentence"
                      onClick={(e) => {
                        e.stopPropagation();
                        speak(firstExample.jp, 'ja-JP');
                      }}
                    />
                  </div>
                )}
              </div>

              <div className="h-1" />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Chunky 3D FSRS Rating Controls */}
      <div className="w-full space-y-2">
        {isSRSMode ? (
          <div className="min-h-[68px]">
            {isFlipped ? (
              <div className="grid grid-cols-4 gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => handleRating(Rating.Again)}
                  className="btn-quest btn-quest-coral py-3 px-2 flex-col gap-0.5"
                >
                  <span className="text-[11px] font-black uppercase tracking-wide">1 · Again</span>
                  <span className="text-xs font-extrabold opacity-95">
                    {previews?.[Rating.Again]?.interval || '< 10m'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRating(Rating.Hard)}
                  className="btn-quest btn-quest-amber py-3 px-2 flex-col gap-0.5"
                >
                  <span className="text-[11px] font-black uppercase tracking-wide">2 · Hard</span>
                  <span className="text-xs font-extrabold opacity-95">
                    {previews?.[Rating.Hard]?.interval || '1d'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRating(Rating.Good)}
                  className="btn-quest btn-quest-emerald py-3 px-2 flex-col gap-0.5"
                >
                  <span className="text-[11px] font-black uppercase tracking-wide">3 · Good</span>
                  <span className="text-xs font-extrabold opacity-95">
                    {previews?.[Rating.Good]?.interval || '3d'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRating(Rating.Easy)}
                  className="btn-quest btn-quest-sky py-3 px-2 flex-col gap-0.5"
                >
                  <span className="text-[11px] font-black uppercase tracking-wide">4 · Easy</span>
                  <span className="text-xs font-extrabold opacity-95">
                    {previews?.[Rating.Easy]?.interval || '7d'}
                  </span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleFlip}
                className="w-full btn-quest btn-quest-emerald py-3.5 text-sm"
              >
                Show Answer (Space)
              </button>
            )}
          </div>
        ) : (
          <div className="flex gap-3">
            <button
              type="button"
              onClick={handlePrev}
              className="flex-1 btn-quest btn-quest-white py-3 text-xs"
            >
              ← Previous
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="flex-1 btn-quest btn-quest-emerald py-3 text-xs"
            >
              Next →
            </button>
          </div>
        )}

        <p className="text-center text-[11px] font-bold text-muted-foreground">
          Space to flip · 1–4 to rate · Z to undo · R for audio · Swipe left/right on mobile
        </p>
      </div>
    </div>
  );
};

export default FlashcardViewer;
