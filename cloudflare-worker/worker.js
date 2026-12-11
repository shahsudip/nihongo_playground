/**
 * Cloudflare Worker — Secure Gemini Level Check Generator Proxy
 *
 * Keeps GEMINI_API_KEY 100% hidden on Cloudflare's edge (free tier: 100,000 req/day).
 * Called on-demand ONLY when a user clicks a JLPT level for the first time.
 *
 * Deploy:
 *   cd cloudflare-worker
 *   npx wrangler login
 *   npx wrangler secret put GEMINI_API_KEY
 *   npx wrangler deploy
 */

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const ALLOWED_ORIGINS = [
  'https://shahsudip.github.io',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
];

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : 'https://shahsudip.github.io';
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const headers = corsHeaders(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    if (request.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405, headers });
    }

    if (!env.GEMINI_API_KEY) {
      return Response.json({ error: 'Server missing GEMINI_API_KEY secret.' }, { status: 500, headers });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: 'Invalid JSON body.' }, { status: 400, headers });
    }

    const level = String(body?.level || 'N3').toUpperCase();
    if (!['N5', 'N4', 'N3', 'N2', 'N1'].includes(level)) {
      return Response.json({ error: 'Level must be N5, N4, N3, N2, or N1.' }, { status: 400, headers });
    }

    const kanjiSamples = Array.isArray(body?.kanjiSamples) ? body.kanjiSamples.slice(0, 20) : [];
    const vocabSamples = Array.isArray(body?.vocabSamples) ? body.vocabSamples.slice(0, 25) : [];

    const kanjiBlock = kanjiSamples
      .map((k) => `- ${k.kanji} (On: ${k.onyomi || '-'}, Kun: ${k.kunyomi || '-'}, Meaning: ${k.meaning || '-'})`)
      .join('\n');
    const vocabBlock = vocabSamples
      .map((v) => `- ${v.japanese} [${v.hiragana || v.romaji || ''}] = ${v.english || ''}`)
      .join('\n');

    const prompt = `You are a Chief Official Exam Writer for JLPT, NAT-TEST, and JFT-Basic.
Author a DIFFICULT, EXAM-AUTHENTIC 20-question 文字・語彙 (Kanji & Vocabulary ONLY) exam for JLPT ${level}.

STRICT RULES:
1. NO Grammar, NO Reading Passages, NO Listening. ONLY Kanji & Vocabulary.
2. Base every question on the shuffled ${level} Kanji & Vocabulary list below.
3. Exact 4-section order (20 questions total):
   - Q1-Q5 ("kanji_reading" / "問題1 漢字読み"): Natural Japanese sentence with target Kanji underlined using <u>...</u>. All 4 options MUST be hiragana.
   - Q6-Q10 ("kanji_writing" / "問題2 表記"): Natural Japanese sentence with target hiragana underlined using <u>...</u>. All 4 options MUST contain Kanji.
   - Q11-Q15 ("vocab_context" / "問題3 文脈規定"): Natural Japanese sentence with （　　　） blank.
   - Q16-Q20 ("vocab_usage" / "問題4 言い換え・用法"): Synonym paraphrase (<u>target</u>) or correct sentence usage.
4. Make distractors genuinely confusing (rendaku/dakuten traps, long-vowel traps, small っ traps, lookalike kanji, near-synonym collocations). Distribute "correct" (1..4) evenly.
5. Every item MUST include a clean HTML "explanation" using ONLY <b> and <br/> (NO markdown ** or ###):
   "<b>【正解】X. (answer)</b><br/><b>【解説】</b>Meaning, reading, and natural English translation.<br/><b>【誤答の罠】</b>Why the tricky distractors are wrong."

SHUFFLED ${level} KANJI LIST:
${kanjiBlock || `(Use authentic JLPT ${level} Kanji)`}

SHUFFLED ${level} VOCABULARY LIST:
${vocabBlock || `(Use authentic JLPT ${level} Vocabulary)`}

Return ONLY a valid JSON array of 20 objects.`;

    const responseSchema = {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          examSection: { type: 'STRING', enum: ['kanji_reading', 'kanji_writing', 'vocab_context', 'vocab_usage'] },
          typeLabel: { type: 'STRING' },
          instructions: { type: 'STRING' },
          stem: { type: 'STRING' },
          options: { type: 'ARRAY', items: { type: 'STRING' } },
          correct: { type: 'INTEGER' },
          explanation: { type: 'STRING' },
        },
        required: ['examSection', 'typeLabel', 'instructions', 'stem', 'options', 'correct', 'explanation'],
      },
    };

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
    const gemRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.5,
          maxOutputTokens: 16384,
          responseMimeType: 'application/json',
          responseSchema,
        },
      }),
    });

    if (!gemRes.ok) {
      const detail = await gemRes.text().catch(() => '');
      return Response.json(
        { error: `Gemini API error (${gemRes.status}): ${detail.slice(0, 200)}` },
        { status: 502, headers }
      );
    }

    const payload = await gemRes.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      parsed = JSON.parse(cleaned);
    }

    const list = Array.isArray(parsed) ? parsed : [];
    const validSections = new Set(['kanji_reading', 'kanji_writing', 'vocab_context', 'vocab_usage']);
    const now = Date.now();
    const questions = list
      .filter((q) => q && typeof q.stem === 'string' && q.stem.trim() && Array.isArray(q.options) && q.options.length === 4)
      .slice(0, 20)
      .map((q, idx) => {
        const sec = validSections.has(q.examSection) ? q.examSection : 'vocab_context';
        const c = Number(q.correct);
        const safeCorrect = c >= 1 && c <= 4 ? c : 1;
        const cleanOptions = q.options.map((o) => String(o).replace(/^[1-4][.．、\s　]+/, '').trim());
        return {
          id: `ai-${level.toLowerCase()}-${now}-${idx}`,
          questionNumber: idx + 1,
          level,
          category: sec,
          examSection: sec,
          typeLabel: q.typeLabel || '文字・語彙',
          instructions: q.instructions || '最もよいものを、１・２・３・４から一つ選びなさい。',
          stem: q.stem.trim(),
          options: cleanOptions,
          correct: safeCorrect,
          explanation: String(q.explanation || `<b>【正解】${safeCorrect}. ${cleanOptions[safeCorrect - 1]}</b>`).trim(),
          sourceType: 'ai_generated',
          sourceLabel: `✨ AI Generated (${level} Kanji & Vocab)`,
          sourceRoute: `/levels/${level.toLowerCase()}/vocabulary-list`,
        };
      });

    if (questions.length < 10) {
      return Response.json({ error: 'AI returned too few valid questions. Please retry.' }, { status: 502, headers });
    }

    return Response.json({ model: GEMINI_MODEL, questions }, { status: 200, headers });
  },
};
