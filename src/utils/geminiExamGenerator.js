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
 * Produces 20 JLPT-style Kanji reading and writing questions with explanations.
 */
export function buildMasterExamPrompt(level, kanjiSamples = [], vocabSamples = []) {
  if (!kanjiSamples.length || !vocabSamples.length) {
    throw new Error('Kanji and Vocabulary source samples are required to generate questions.');
  }

  const kanjiBlock = kanjiSamples
    .slice(0, 20)
    .map((k) => `- ${k.kanji} (On: ${k.onyomi || '-'}, Kun: ${k.kunyomi || '-'}, Meaning: ${k.meaning || '-'})`)
    .join('\n');

  const vocabBlock = vocabSamples
    .slice(0, 25)
    .map((v) => `- ${v.japanese} [${v.hiragana || v.romaji || ''}] = ${v.english || ''}`)
    .join('\n');

  return `You create practice questions in the style of the JLPT (日本語能力試験).
Your task is to author a **DIFFICULT, JLPT-STYLE 20-question Kanji reading and writing test** for **JLPT ${level}**.

STRICT RULES:
1. **NO Grammar questions, NO Reading Passages, NO Listening questions, NO context or synonym questions.** Only Mondai 1 and Mondai 2 Kanji questions.
2. **Base every tested target on the supplied ${level} Kanji and Vocabulary source lists below.** Do not invent target words outside those lists.
3. **Exact 2-Section Structure (20 questions total, in order):**
   - **Q1–Q10 (\`kanji_reading\` / 問題1 漢字読み)**: Natural Japanese sentence with a source-list Kanji word underlined using \`<u>...</u>\`. All 4 options MUST be pure hiragana readings.
   - **Q11–Q20 (\`kanji_writing\` / 問題2 表記)**: Natural Japanese sentence with a source-list vocabulary word written in hiragana and underlined using \`<u>...</u>\`. All 4 options MUST contain Kanji spellings.
4. **MAKE OPTIONS GENUINELY CONFUSING & DIFFICULT (Real JLPT/NAT Trap Engineering):**
   - For **問題1 (Kanji Reading)**: Engineer realistic traps — rendaku/dakuten confusion (e.g., こうか vs ごうか), long-vowel traps (じゅう vs じゅ), small っ traps (いっかい vs いちかい), and alternate On/Kun readings of the same kanji.
   - For **問題2 (Kanji Writing)**: Use level-appropriate visually similar Kanji, homophones with different meanings, and near-miss compounds as distractors.
   - Distribute \`correct\` evenly across 1, 2, 3, and 4 (never cluster all answers on 1).
5. **MANDATORY RICH, QUESTION-SPECIFIC EXPLANATION FOR EVERY QUESTION:**
   - Every item MUST include a thorough \`explanation\` in HTML using \`<b>\` and \`<br/>\`:
     \`<b>【正解】X. (answer)</b><br/>【解説】Explain this target's reading or spelling, meaning, and the sentence's natural English translation.<br/>【誤答の罠】Explain why each of the three distractors is wrong, identifying the specific reading or lookalike-kanji trap.\`
6. **100% Factual Accuracy**: Never fabricate Japanese readings or kanji. Every single question must have exactly ONE unambiguously correct answer.

SELECTED ${level} KANJI SOURCE LIST:
${kanjiBlock}

SELECTED ${level} VOCABULARY SOURCE LIST:
${vocabBlock}

Return ONLY a valid JSON array of exactly 20 objects: the first 10 must be \`kanji_reading\`, and the next 10 must be \`kanji_writing\`. Match this schema:
[
  {
    "examSection": "kanji_reading" | "kanji_writing",
    "typeLabel": "問題1 漢字読み" | "問題2 表記",
    "instructions": "Official Japanese instruction line",
    "stem": "Natural Japanese exam sentence with <u>target</u>",
    "options": ["opt1", "opt2", "opt3", "opt4"],
    "correct": 1,
    "explanation": "<b>【正解】...</b><br/>【解説】...<br/>【誤答の罠】..."
  }
]`;
}

/**
 * Calls Gemini API to generate 20 validated JLPT-style Kanji reading and writing questions.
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
  if (list.length !== 20) {
    throw new Error(`Gemini must return exactly 20 questions; received ${list.length}.`);
  }

  const validSections = new Set(['kanji_reading', 'kanji_writing']);
  const normLevel = String(level || 'N3').toUpperCase();
  const sectionQuestions = {
    kanji_reading: [],
    kanji_writing: [],
  };

  list.forEach((q, idx) => {
    if (
      !q ||
      typeof q.stem !== 'string' ||
      !q.stem.trim() ||
      !Array.isArray(q.options) ||
      q.options.length !== 4 ||
      q.options.some((option) => typeof option !== 'string' || !option.trim()) ||
      typeof q.explanation !== 'string' ||
      !q.explanation.trim() ||
      !validSections.has(q.examSection) ||
      !Number.isInteger(q.correct) ||
      q.correct < 1 ||
      q.correct > 4
    ) {
      throw new Error(`Gemini returned an invalid question at position ${idx + 1}.`);
    }

    sectionQuestions[q.examSection].push(q);
  });

  if (sectionQuestions.kanji_reading.length !== 10 || sectionQuestions.kanji_writing.length !== 10) {
    throw new Error('Gemini must return 10 Kanji reading and 10 Kanji writing questions.');
  }

  const sectionMetadata = {
    kanji_reading: {
      typeLabel: '問題1 漢字読み',
      instructions: '＿＿＿の言葉の読み方として最もよいものを、１・２・３・４から一つ選びなさい。',
    },
    kanji_writing: {
      typeLabel: '問題2 表記',
      instructions: '＿＿＿の言葉を漢字で書くとき、最もよいものを、１・２・３・４から一つ選びなさい。',
    },
  };
  const questionIdPrefix = `gemini-${normLevel}-${Date.now()}`;

  return ['kanji_reading', 'kanji_writing'].flatMap((section) =>
    sectionQuestions[section].map((q, sectionIndex) => {
      const questionNumber = section === 'kanji_reading' ? sectionIndex + 1 : sectionIndex + 11;
      const metadata = sectionMetadata[section];

      return {
        id: `${questionIdPrefix}-${questionNumber}`,
        questionNumber,
        level: normLevel,
        category: section,
        examSection: section,
        typeLabel: metadata.typeLabel,
        instructions: metadata.instructions,
        stem: q.stem,
        options: q.options.map((option) => option.replace(/^[1-4][.．、\s　]+/, '').trim()),
        correct: q.correct,
        explanation: q.explanation,
        sourceType: 'gemini_generated',
        sourceLabel: `Gemini-generated JLPT ${normLevel} Kanji Reading & Writing`,
        sourceRoute: `/levels/${normLevel.toLowerCase()}/vocabulary-list`,
      };
    })
  );
}
