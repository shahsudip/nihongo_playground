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
const FIREBASE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const MAX_REQUEST_CHARS = 128_000;
const ALLOWED_ORIGINS = [
  'https://shahsudip.github.io',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
];

let firebaseSigningKeys = [];
let firebaseSigningKeysExpireAt = 0;

function corsHeaders(origin) {
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (ALLOWED_ORIGINS.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function decodeJwtPart(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}

async function refreshFirebaseSigningKeys(fetcher) {
  const response = await fetcher(FIREBASE_JWKS_URL);
  if (!response.ok) throw new Error(`Firebase signing key request returned HTTP ${response.status}.`);

  const payload = await response.json();
  if (!Array.isArray(payload?.keys)) throw new Error('Firebase signing keys response was invalid.');

  firebaseSigningKeys = payload.keys;
  const maxAgeMatch = (response.headers.get('Cache-Control') || '').match(/max-age=(\d+)/i);
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 300;
  firebaseSigningKeysExpireAt = Date.now() + Math.max(60, Math.min(maxAgeSeconds, 86_400)) * 1000;
}

async function getFirebaseSigningKey(kid, fetcher) {
  if (!firebaseSigningKeys.length || Date.now() >= firebaseSigningKeysExpireAt) {
    await refreshFirebaseSigningKeys(fetcher);
  }

  let key = firebaseSigningKeys.find((candidate) => candidate.kid === kid);
  if (!key) {
    await refreshFirebaseSigningKeys(fetcher);
    key = firebaseSigningKeys.find((candidate) => candidate.kid === kid);
  }
  return key || null;
}

async function verifyFirebaseIdToken(token, projectId, fetcher = fetch) {
  if (typeof token !== 'string' || token.length > 8192) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  let header;
  let claims;
  try {
    header = decodeJwtPart(parts[0]);
    claims = decodeJwtPart(parts[1]);
  } catch {
    return null;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (
    header?.alg !== 'RS256' ||
    typeof header.kid !== 'string' ||
    claims?.aud !== projectId ||
    claims?.iss !== `https://securetoken.google.com/${projectId}` ||
    typeof claims?.sub !== 'string' ||
    claims.sub.length === 0 ||
    claims.sub.length > 128 ||
    !Number.isInteger(claims.iat) ||
    !Number.isInteger(claims.exp) ||
    claims.iat > nowSeconds + 30 ||
    claims.exp <= nowSeconds - 30 ||
    (Number.isInteger(claims.auth_time) && claims.auth_time > nowSeconds + 30)
  ) {
    return null;
  }

  const signingKey = await getFirebaseSigningKey(header.kid, fetcher);
  if (!signingKey) return null;

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    signingKey,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );
  const signedContent = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const isValid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    decodeBase64Url(parts[2]),
    signedContent
  );
  return isValid ? claims.sub : null;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const headers = corsHeaders(origin);

    if (origin && !ALLOWED_ORIGINS.includes(origin)) {
      return Response.json({ error: 'Origin not allowed.' }, { status: 403, headers });
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    const pathname = new URL(request.url).pathname;
    if (pathname !== '/api/generate-level-check' && pathname !== '/api/generate-card-visual') {
      return Response.json({ error: 'Not found.' }, { status: 404, headers });
    }

    if (request.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405, headers });
    }

    if (!env.FIREBASE_PROJECT_ID) {
      return Response.json({ error: 'Server missing FIREBASE_PROJECT_ID configuration.' }, { status: 500, headers });
    }

    const bearerToken = request.headers.get('Authorization') || '';
    const tokenMatch = bearerToken.match(/^Bearer (.+)$/i);
    if (!tokenMatch) {
      return Response.json({ error: 'Sign in is required to generate an exam.' }, { status: 401, headers });
    }

    let uid;
    try {
      uid = await verifyFirebaseIdToken(tokenMatch[1], env.FIREBASE_PROJECT_ID);
    } catch (error) {
      console.error('Could not verify Firebase ID token:', error?.message);
      return Response.json({ error: 'Authentication is temporarily unavailable. Please try again.' }, { status: 503, headers });
    }
    if (!uid) {
      return Response.json({ error: 'Your sign-in has expired. Please sign in again.' }, { status: 401, headers });
    }

    if (!env.GEMINI_API_KEY) {
      return Response.json({ error: 'Server missing GEMINI_API_KEY secret.' }, { status: 500, headers });
    }

    let body;
    try {
      const rawBody = await request.text();
      if (rawBody.length > MAX_REQUEST_CHARS) {
        return Response.json({ error: 'Request is too large.' }, { status: 413, headers });
      }
      body = JSON.parse(rawBody);
    } catch {
      return Response.json({ error: 'Invalid JSON body.' }, { status: 400, headers });
    }

    if (pathname === '/api/generate-card-visual') {
      const word = String(body?.word || '').trim().slice(0, 80);
      const reading = String(body?.reading || '').trim().slice(0, 80);
      const meaning = String(body?.meaning || '').trim().slice(0, 160);
      const category = String(body?.category || 'vocabulary').trim().slice(0, 30);
      const cardLevel = String(body?.level || 'N3').toUpperCase();

      if (!word || !meaning) {
        return Response.json({ error: 'word and meaning are required.' }, { status: 400, headers });
      }

      const visualPrompt = [
        'Create a charming, ultra-clear 1:1 visual mnemonic illustration in a warm modern Japanese storybook / Nintendo-style 3D clay-toy aesthetic.',
        `The scene MUST visually express the meaning "${meaning}" (Japanese ${category}: ${word}${reading ? ` / ${reading}` : ''}) through an expressive person or cute animal acting out a clear real-life Japanese situation so a learner understands the meaning instantly just by looking at the picture.`,
        'Use vivid body language, facial expression, and clear everyday props/context.',
        'STRICT RULES: ZERO text, ZERO letters, ZERO kanji, ZERO hiragana, ZERO numbers, ZERO speech bubbles, ZERO watermarks. Clean warm-ivory framing.',
      ].join(' ');

      const sentencePrompt = `Write ONE short, natural, everyday Japanese example sentence at JLPT ${cardLevel} level that MUST contain the exact word "${word}" (${reading ? `${reading} = ` : ''}${meaning}).
Return ONLY a valid JSON object: {"jp":"Japanese sentence containing ${word}","kana":"full hiragana reading","en":"natural English translation"}`;

      const imageModel = 'gemini-3.1-flash-image';
      const imgEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${imageModel}:generateContent`;
      const textEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

      const fetchImage = async () => {
        const res = await fetch(imgEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: visualPrompt }] }],
            generationConfig: {
              responseModalities: ['IMAGE'],
            },
          }),
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => null);
          const msg = errJson?.error?.message || `HTTP ${res.status}`;
          throw new Error(msg);
        }
        const payload = await res.json().catch(() => null);
        const parts = payload?.candidates?.[0]?.content?.parts || [];
        const inlinePart = parts.find((p) => p?.inlineData?.data);
        if (!inlinePart?.inlineData?.data) throw new Error('No image returned');
        return {
          mimeType: inlinePart.inlineData.mimeType || 'image/png',
          imageBase64: inlinePart.inlineData.data,
        };
      };

      const fetchSentence = async () => {
        try {
          const res = await fetch(textEndpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': env.GEMINI_API_KEY,
            },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: sentencePrompt }] }],
              generationConfig: {
                temperature: 0.4,
                maxOutputTokens: 256,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: 'OBJECT',
                  properties: {
                    jp: { type: 'STRING' },
                    kana: { type: 'STRING' },
                    en: { type: 'STRING' },
                  },
                  required: ['jp', 'en'],
                },
              },
            }),
          });
          if (!res.ok) return null;
          const payload = await res.json().catch(() => null);
          const raw = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const parsed = JSON.parse(raw);
          if (parsed?.jp && parsed?.en) {
            return {
              jp: String(parsed.jp).trim(),
              kana: String(parsed.kana || '').trim(),
              en: String(parsed.en).trim(),
            };
          }
          return null;
        } catch {
          return null;
        }
      };

      let imageResult;
      let exampleSentence = null;
      try {
        [imageResult, exampleSentence] = await Promise.all([fetchImage(), fetchSentence()]);
      } catch (error) {
        console.error('Gemini card visual request failed:', error?.message);
        return Response.json({ error: `AI visual generation failed (${error?.message || 'error'}).` }, { status: 502, headers });
      }

      return Response.json(
        {
          model: imageModel,
          mimeType: imageResult.mimeType,
          imageBase64: imageResult.imageBase64,
          exampleSentence,
        },
        { status: 200, headers }
      );
    }

    const level = String(body?.level || 'N3').toUpperCase();
    if (!['N5', 'N4', 'N3', 'N2', 'N1'].includes(level)) {
      return Response.json({ error: 'Level must be N5, N4, N3, N2, or N1.' }, { status: 400, headers });
    }

    const kanjiSamples = Array.isArray(body?.kanjiSamples)
      ? body.kanjiSamples.filter((sample) => sample && typeof sample === 'object').slice(0, 20)
      : [];
    const vocabSamples = Array.isArray(body?.vocabSamples)
      ? body.vocabSamples.filter((sample) => sample && typeof sample === 'object').slice(0, 25)
      : [];
    const parseCompoundExample = (example) => {
      if (typeof example === 'string') {
        const match = example.match(/\[JPN\]([\s\S]*?)\[JPN_KANA\]([\s\S]*?)\[ROMAJI\]([\s\S]*?)\[ENG\]([\s\S]*)/);
        if (!match) return null;
        return {
          japanese: match[1].trim(),
          reading: match[2].trim(),
          meaning: match[4].trim(),
        };
      }

      if (example && typeof example === 'object' && typeof example.japanese === 'string') {
        return {
          japanese: example.japanese.trim(),
          reading: String(example.hiragana || '').trim(),
          meaning: String(example.english || '').trim(),
        };
      }

      return null;
    };
    const compoundExamples = Array.from(
      new Map(
        kanjiSamples
          .flatMap((kanji) =>
            (Array.isArray(kanji?.wordExamples) ? kanji.wordExamples : [])
              .map(parseCompoundExample)
              .filter((example) => example?.japanese && example.reading)
          )
          .map((example) => [example.japanese.normalize('NFKC'), example])
      ).values()
    );

    if (compoundExamples.length < 10) {
      return Response.json(
        { error: 'At least 10 Kanji List compound words with readings are required to generate this exam.' },
        { status: 422, headers }
      );
    }

    const kanjiBlock = kanjiSamples
      .map((k) => {
        const compounds = (Array.isArray(k?.wordExamples) ? k.wordExamples : [])
          .map(parseCompoundExample)
          .filter((example) => example?.japanese && example.reading)
          .map((example) => `${example.japanese} [${example.reading}] = ${example.meaning || '-'}`);
        return `- ${k.kanji} (On: ${k.onyomi || '-'}, Kun: ${k.kunyomi || '-'}, Meaning: ${k.meaning || '-'})\n  Compound words from this list: ${compounds.join('; ')}`;
      })
      .join('\n');
    const vocabBlock = vocabSamples
      .map((v) => `- ${v.japanese} [${v.hiragana || v.romaji || ''}] = ${v.english || ''}`)
      .join('\n');

    const shuffleArray = (arr) => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const assignedCompounds = shuffleArray(compoundExamples).slice(0, 10);
    const assignedBlock = assignedCompounds
      .map((ex, idx) => {
        if (idx < 5) {
          return `- Q${idx + 1} (kanji_reading): underline EXACTLY <u>${ex.japanese}</u>, set correctOption = "${ex.reading}" (${ex.meaning || '-'})`;
        }
        return `- Q${idx + 1} (kanji_writing): underline EXACTLY <u>${ex.reading}</u>, set correctOption = "${ex.japanese}" (${ex.meaning || '-'})`;
      })
      .join('\n');

    const prompt = `You are a Chief Official Exam Writer for JLPT, NAT-TEST, and JFT-Basic.
Author a DIFFICULT, EXAM-AUTHENTIC 20-question 文字・語彙 (Kanji & Vocabulary ONLY) exam for JLPT ${level}.

STRICT RULES:
1. NO Grammar, NO Reading Passages, NO Listening. ONLY Kanji & Vocabulary.
2. Use only target words present in the supplied lists. Natural surrounding sentence words may be added, but never invent the tested target.
3. Q1-Q10 MUST use 10 different compound words (熟語) from the "Compound words from this list" entries below. NEVER test an isolated single kanji, NEVER conjugate the underlined target, and NEVER invent a compound that is absent from those entries.
4. Exact 4-section order (20 questions total):
   - Q1-Q5 ("kanji_reading" / "問題1 漢字読み"): Write a natural Japanese sentence with the exact assigned compound underlined using <u>...</u>. Set "correctOption" to that compound's exact listed hiragana reading. All 4 options MUST be pure hiragana.
   - Q6-Q10 ("kanji_writing" / "問題2 表記"): Write a natural Japanese sentence with the exact assigned hiragana reading underlined using <u>...</u>. Set "correctOption" to that compound's exact listed Kanji form. All 4 options MUST contain Kanji.
   - Q11-Q15 ("vocab_context" / "問題3 文脈規定"): Use target words from the supplied vocabulary list in a natural Japanese sentence with a （　　　） blank.
   - Q16-Q20 ("vocab_usage" / "問題4 言い換え・用法"): Use target words from the supplied vocabulary list in a synonym paraphrase (<u>target</u>) or correct sentence usage.
5. Put the ONE unequivocally correct answer in "correctOption" and put 3 genuinely confusing WRONG answers in "distractors" (rendaku/dakuten traps, long-vowel traps, small っ traps, lookalike kanji, near-synonym collocations). For Q1-Q10, use readings and Kanji forms from the supplied compound entries for distractors whenever possible. All four choices MUST be distinct; never repeat an answer using different spacing, character width, or Unicode forms.
6. Every item MUST include a clean HTML "explanation" using ONLY <b> and <br/> (NO markdown ** or ###, NO option numbers since options will be shuffled):
   "<b>【解説】</b>Meaning, reading, and natural English translation.<br/><b>【誤答の罠】</b>Why the tricky distractors are wrong."

MANDATORY ASSIGNED TARGETS FOR Q1-Q10 (copy these exact strings verbatim into <u>...</u> and correctOption without conjugating them):
${assignedBlock}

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
          correctOption: { type: 'STRING' },
          distractors: { type: 'ARRAY', items: { type: 'STRING' } },
          explanation: { type: 'STRING' },
        },
        required: ['examSection', 'typeLabel', 'instructions', 'stem', 'correctOption', 'distractors', 'explanation'],
      },
    };

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
    const requestQuestions = async (promptText) => {
      let gemRes;
      try {
        gemRes = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: promptText }] }],
            generationConfig: {
              temperature: 0.45,
              maxOutputTokens: 16384,
              responseMimeType: 'application/json',
              responseSchema,
            },
          }),
        });
      } catch (error) {
        console.error('Gemini request failed:', error?.message);
        return {
          response: Response.json(
            { error: 'Could not reach the AI question generator. Please try again.' },
            { status: 502, headers }
          ),
        };
      }

      if (!gemRes.ok) {
        return {
          response: Response.json(
            { error: `AI question generation failed (HTTP ${gemRes.status}). Please try again.` },
            { status: 502, headers }
          ),
        };
      }

      let payload;
      try {
        payload = await gemRes.json();
      } catch {
        return {
          response: Response.json(
            { error: 'AI question generator returned an unreadable response. Please retry.' },
            { status: 502, headers }
          ),
        };
      }

      const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
        try {
          parsed = JSON.parse(cleaned);
        } catch {
          return {
            response: Response.json(
              { error: 'AI returned an invalid question format. Please retry.' },
              { status: 502, headers }
            ),
          };
        }
      }

      return { list: Array.isArray(parsed) ? parsed : [] };
    };

    const validSections = new Set(['kanji_reading', 'kanji_writing', 'vocab_context', 'vocab_usage']);
    const expectedSectionOrder = [
      ...Array(5).fill('kanji_reading'),
      ...Array(5).fill('kanji_writing'),
      ...Array(5).fill('vocab_context'),
      ...Array(5).fill('vocab_usage'),
    ];
    const cleanOpt = (s) => String(s || '').replace(/^[1-4１-４][.．、\s　]+/, '').trim();
    const normalizeOptionKey = (option) => cleanOpt(option)
      .normalize('NFKC')
      .replace(/[\u200B-\u200D\uFEFF\u2060]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    const getUnderlinedText = (stem) => {
      const match = String(stem || '').match(/<u\b[^>]*>([\s\S]*?)<\/u>/i);
      return match
        ? match[1].replace(/<rt\b[^>]*>[\s\S]*?<\/rt>/gi, '').replace(/<[^>]+>/g, '').trim()
        : '';
    };
    const getUniqueDistractors = (options, answer) => {
      const answerKey = normalizeOptionKey(answer);
      const seen = new Set(answerKey ? [answerKey] : []);
      const unique = [];

      for (const rawOption of options) {
        const option = cleanOpt(rawOption);
        const key = normalizeOptionKey(option);
        if (!option || !key || seen.has(key)) continue;
        seen.add(key);
        unique.push(option);
      }

      return unique;
    };

    const validateAndBuildQuestions = (list) => {
      const usedCompoundTargets = new Set();
      const isGroundedCompoundQuestion = (question) => {
        if (question.examSection !== 'kanji_reading' && question.examSection !== 'kanji_writing') return true;

        const underlined = normalizeOptionKey(getUnderlinedText(question.stem));
        const answer = normalizeOptionKey(cleanOpt(question.correctOption));
        if (!underlined || !answer) return false;

        const matchedExample = compoundExamples.find((example) => {
          const japanese = normalizeOptionKey(example.japanese);
          const reading = normalizeOptionKey(example.reading);
          return question.examSection === 'kanji_reading'
            ? underlined === japanese && answer === reading
            : underlined === reading && answer === japanese;
        });
        if (!matchedExample) return false;

        const targetKey = normalizeOptionKey(matchedExample.japanese);
        if (usedCompoundTargets.has(targetKey)) return false;
        usedCompoundTargets.add(targetKey);
        return true;
      };

      const now = Date.now();
      return list
        .filter((q) => {
          if (!q || typeof q.stem !== 'string' || !q.stem.trim()) return false;
          if (!validSections.has(q.examSection)) return false;
          const ans = cleanOpt(q.correctOption);
          if (!ans || !normalizeOptionKey(ans) || !Array.isArray(q.distractors)) return false;
          return getUniqueDistractors(q.distractors, ans).length >= 3 && isGroundedCompoundQuestion(q);
        })
        .slice(0, 20)
        .map((q, idx) => {
          const sec = validSections.has(q.examSection) ? q.examSection : 'vocab_context';
          const ans = cleanOpt(q.correctOption);
          const uniqueWrong = getUniqueDistractors(q.distractors, ans).slice(0, 3);
          const options = shuffleArray([ans, ...uniqueWrong]);
          const correct = options.indexOf(ans) + 1;
          const rawExp = String(q.explanation || '')
            .replace(/^<b>【正解】[\s\S]*?<\/b>\s*(<br\s*\/?>\s*)?/i, '')
            .trim();
          const explanation = `<b>【正解】${correct}. ${ans}</b>${rawExp ? `<br/>${rawExp}` : ''}`;

          return {
            id: `ai-${level.toLowerCase()}-${now}-${idx}`,
            questionNumber: idx + 1,
            level,
            category: sec,
            examSection: sec,
            typeLabel: q.typeLabel || '文字・語彙',
            instructions: q.instructions || '最もよいものを、１・２・３・４から一つ選びなさい。',
            stem: q.stem.trim(),
            options,
            correct,
            correctOption: ans,
            explanation,
            sourceType: 'ai_generated',
            sourceLabel: `✨ AI Generated (${level} Kanji & Vocab)`,
            sourceRoute: `/levels/${level.toLowerCase()}/vocabulary-list`,
          };
        });
    };

    const isCompleteExam = (qs) =>
      qs.length === 20 && qs.every((question, index) => question.examSection === expectedSectionOrder[index]);

    let attemptResult = await requestQuestions(prompt);
    if (attemptResult.response) return attemptResult.response;
    let questions = validateAndBuildQuestions(attemptResult.list);

    if (!isCompleteExam(questions)) {
      const correctionPrompt = `${prompt}\n\nVALIDATION CORRECTION: Your previous response had only ${questions.length}/20 valid questions. Strictly use the exact 10 MANDATORY ASSIGNED TARGETS for Q1-Q10 verbatim inside <u>...</u> and correctOption without conjugating them, provide 3 distinct wrong distractors for every question, and return exactly 20 questions in the 4-section order (5 kanji_reading, 5 kanji_writing, 5 vocab_context, 5 vocab_usage).`;
      attemptResult = await requestQuestions(correctionPrompt);
      if (attemptResult.response) return attemptResult.response;
      questions = validateAndBuildQuestions(attemptResult.list);
    }

    if (!isCompleteExam(questions)) {
      return Response.json(
        { error: 'AI did not return 20 valid questions in the required four-section order with listed compound-word targets. Please retry.' },
        { status: 502, headers }
      );
    }

    return Response.json({ model: GEMINI_MODEL, questions }, { status: 200, headers });
  },
};
