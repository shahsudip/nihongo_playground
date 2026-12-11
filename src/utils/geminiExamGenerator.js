// src/utils/geminiExamGenerator.js
// Generates difficult, exam-authentic JLPT / NAT-TEST / JFT-Basic Kanji & Vocabulary (文字・語彙)
// questions with intentionally confusing distractors and rich bilingual explanations
// from a shuffled subset of the selected level's Kanji List & Vocabulary List.
//
// Security: API key is read strictly from user's browser localStorage or runtime parameter
// and is NEVER hardcoded in source control.

const STORAGE_KEY = 'nihongo_gemini_api_key';
const DEFAULT_MODEL = 'gemini-2.5-flash';

export function getSavedGeminiApiKey() {
  try {
    return (localStorage.getItem(STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveGeminiApiKey(key) {
  try {
    const clean = String(key || '').trim();
    if (!clean) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, clean);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Top-level JLPT / NAT-TEST / JFT-Basic Master Exam Authoring Prompt.
 * Produces 20 difficult, high-trap Kanji & Vocabulary questions with full explanations.
 */
export function buildMasterExamPrompt(level, kanjiSamples = [], vocabSamples = []) {
  const kanjiBlock = kanjiSamples
    .slice(0, 20)
    .map((k) => `- ${k.kanji} (On: ${k.onyomi || '-'}, Kun: ${k.kunyomi || '-'}, Meaning: ${k.meaning || '-'})`)
    .join('\n');

  const vocabBlock = vocabSamples
    .slice(0, 25)
    .map((v) => `- ${v.japanese} [${v.hiragana || v.romaji || ''}] = ${v.english || ''}`)
    .join('\n');

  return `You are a Chief Official Exam Writer for the JLPT (日本語能力試験), NAT-TEST, and JFT-Basic (国際交流基金日本語基礎テスト).
Your task is to author a **DIFFICULT, EXAM-AUTHENTIC 20-question 文字・語彙 (Kanji & Vocabulary ONLY)** test for **JLPT ${level}**.

STRICT RULES:
1. **NO Grammar questions, NO Reading Passages, NO Listening questions.** ONLY Kanji & Vocabulary (文字・語彙).
2. **Base every question on the shuffled ${level} Kanji & Vocabulary source list below** (use these exact words/kanji as the tested targets).
3. **Exact 4-Section Official Exam Structure (20 questions total, in order):**
   - **Q1–Q5 (\`kanji_reading\` / 問題1 漢字読み)**: Natural Japanese sentence with target Kanji underlined using \`<u>...</u>\`. All 4 options MUST be pure hiragana.
   - **Q6–Q10 (\`kanji_writing\` / 問題2 表記)**: Natural Japanese sentence with target hiragana word underlined using \`<u>...</u>\`. All 4 options MUST contain Kanji.
   - **Q11–Q15 (\`vocab_context\` / 問題3 文脈規定)**: Natural Japanese sentence with \`（　　　）\` blank where ONLY ONE vocabulary word fits collocationally and semantically.
   - **Q16–Q20 (\`vocab_usage\` / 問題4 言い換え・用法)**: Either synonym paraphrase (\`<u>target</u>\` → closest meaning) OR correct sentence usage (\`<b>target</b>\` → pick the ONE natural sentence out of 4).
4. **MAKE OPTIONS GENUINELY CONFUSING & DIFFICULT (Real JLPT/NAT Trap Engineering):**
   - For **問題1 (Kanji Reading)**: Engineer realistic traps — rendaku/dakuten confusion (e.g., こうか vs ごうか), long-vowel traps (じゅう vs じゅ), small っ traps (いっかい vs いちかい), and alternate On/Kun readings of the same kanji.
   - For **問題2 (Kanji Writing)**: Use visually similar lookalike Kanji (e.g., 験/険/検, 記/紀/起, 評/平/表), homophones with different meanings (e.g., 対象 vs 対照 vs 対称), and near-miss compounds.
   - For **問題3 (Context)**: Use 4 same-level words of the SAME part of speech where the wrong options look plausible at first glance but fail Japanese collocation or nuance.
   - For **問題4 (Paraphrase/Usage)**: Make distractors share surface keywords or partial meanings so only true mastery identifies the exact match.
   - Distribute \`correct\` evenly across 1, 2, 3, and 4 (never cluster all answers on 1).
5. **MANDATORY RICH EXPLANATION FOR EVERY QUESTION:**
   - Every item MUST include a thorough \`explanation\` in HTML using \`<b>\` and \`<br/>\`:
     \`<b>【正解】X. (answer)</b><br/>【解説】Clear explanation of the target word/kanji reading, meaning, and natural English translation of the sentence.<br/>【誤答の罠】Briefly explain why the tricky distractors are wrong (e.g., rendaku trap, lookalike kanji meaning, or wrong collocation).\`
6. **100% Factual Accuracy**: Never fabricate Japanese readings or kanji. Every single question must have exactly ONE unambiguously correct answer.

SHUFFLED ${level} KANJI SOURCE LIST:
${kanjiBlock || `(Use authentic JLPT ${level} Kanji)`}

SHUFFLED ${level} VOCABULARY SOURCE LIST:
${vocabBlock || `(Use authentic JLPT ${level} Vocabulary)`}

Return ONLY a valid JSON array of 20 objects matching this exact schema:
[
  {
    "examSection": "kanji_reading" | "kanji_writing" | "vocab_context" | "vocab_usage",
    "typeLabel": "問題1 漢字読み" | "問題2 表記" | "問題3 文脈規定" | "問題4 言い換え・用法",
    "instructions": "Official Japanese instruction line",
    "stem": "Natural Japanese exam sentence with <u>target</u> or （　　　）",
    "options": ["opt1", "opt2", "opt3", "opt4"],
    "correct": 1,
    "explanation": "<b>【正解】...</b><br/>【解説】...<br/>【誤答の罠】..."
  }
]`;
}

/**
 * Calls Gemini API with structured JSON output to generate 20 difficult Kanji & Vocab questions.
 */
export async function generateHardExamWithGemini({
  apiKey,
  level = 'N3',
  kanjiSamples = [],
  vocabSamples = [],
  model = DEFAULT_MODEL,
}) {
  const cleanKey = (apiKey || getSavedGeminiApiKey()).trim();
  if (!cleanKey) {
    throw new Error('Missing Gemini API key.');
  }

  const prompt = buildMasterExamPrompt(level, kanjiSamples, vocabSamples);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cleanKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.55,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 180) || response.statusText}`);
  }

  const payload = await response.json();
  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    parsed = JSON.parse(cleaned);
  }

  const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.questions) ? parsed.questions : [];
  const validSections = new Set(['kanji_reading', 'kanji_writing', 'vocab_context', 'vocab_usage']);
  const normLevel = String(level || 'N3').toUpperCase();

  const normalized = list
    .filter((q) => q && q.stem && Array.isArray(q.options) && q.options.length === 4)
    .slice(0, 20)
    .map((q, idx) => {
      const sec = validSections.has(q.examSection) ? q.examSection : 'vocab_context';
      const correctNum = Number(q.correct);
      const safeCorrect = correctNum >= 1 && correctNum <= 4 ? correctNum : 1;
      return {
        id: `gemini-hard-${normLevel}-${Date.now()}-${idx}`,
        questionNumber: idx + 1,
        level: normLevel,
        category: sec,
        examSection: sec,
        typeLabel: q.typeLabel || '文字・語彙',
        instructions: q.instructions || '最もよいものを、１・２・３・４から一つ選びなさい。',
        stem: String(q.stem),
        options: q.options.map((o) => String(o).replace(/^[1-4][.．、\s　]+/, '').trim()),
        correct: safeCorrect,
        explanation: q.explanation || `<b>【正解】${safeCorrect}. ${q.options[safeCorrect - 1]}</b>`,
        sourceType: 'gemini_hard_mode',
        sourceLabel: `🔥 Gemini AI Hard Exam (${normLevel} Kanji & Vocab Lists)`,
        sourceRoute: `/levels/${normLevel.toLowerCase()}/vocabulary-list`,
      };
    });

  if (normalized.length < 10) {
    throw new Error('Gemini returned too few valid questions.');
  }

  return normalized;
}
