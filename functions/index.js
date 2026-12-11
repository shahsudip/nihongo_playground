const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
admin.initializeApp();
const openAiApiKey = defineSecret('OPENAI_API_KEY');
const geminiApiKey = defineSecret('GEMINI_API_KEY');
const REGION = 'asia-northeast1';
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const VIDEO_COLLECTION = 'listeningVideos';
const MAX_TRANSCRIPT_LENGTH = 6000;
const MIN_REQUEST_INTERVAL_MS = 5 * 60 * 1000;
function requireUser(request) { if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in is required to generate or view listening videos.'); return request.auth.uid; }
function validChapterId(value) { return typeof value === 'string' && /^[a-z0-9-]{1,80}$/i.test(value); }
function toVisualPrompt(transcript) { const dialogue = transcript.replace(/\s+/g, ' ').trim().slice(0, MAX_TRANSCRIPT_LENGTH); return ['Create a 12-second, vertical, silent visual study aid for this Japanese listening dialogue.', 'Infer the specific setting, relationships, mood, practical action, and fictional Japanese adult persona(s) from the dialogue. Make those choices unique to this script; do not use a generic classroom or a repeated stock scene.', 'Show a believable, expressive moment that helps a learner understand the context. Cinematic but natural live-action educational style.', 'No subtitles, no written Japanese, no readable text, no logos, no watermarks, no voice, and no lip-synced dialogue. The application supplies the synchronized audio and animated Japanese subtitles.', `Dialogue context: ${dialogue}`].join(' '); }
async function getOpenAiVideo(videoId) { const response = await fetch(`https://api.openai.com/v1/videos/${videoId}`, { headers: { Authorization: `Bearer ${openAiApiKey.value()}` } }); if (!response.ok) throw new Error(`OpenAI status request failed (${response.status}).`); return response.json(); }
async function persistCompletedVideo(chapterId, videoId, metadata) { const contentResponse = await fetch(`https://api.openai.com/v1/videos/${videoId}/content`, { headers: { Authorization: `Bearer ${openAiApiKey.value()}` } }); if (!contentResponse.ok) throw new Error(`OpenAI video download failed (${contentResponse.status}).`); const storagePath = `listening-videos/${chapterId}/${videoId}.mp4`; await admin.storage().bucket().file(storagePath).save(Buffer.from(await contentResponse.arrayBuffer()), { contentType: 'video/mp4', metadata: { cacheControl: 'public,max-age=31536000,immutable' } }); await admin.firestore().collection(VIDEO_COLLECTION).doc(chapterId).set({ status: 'completed', storagePath, completedAt: admin.firestore.FieldValue.serverTimestamp(), openAiVideoId: videoId, model: metadata.model || 'sora-2', error: null }, { merge: true }); return storagePath; }
exports.generateListeningVideo = onCall({ region: REGION, secrets: [openAiApiKey], timeoutSeconds: 120 }, async (request) => { const uid = requireUser(request); const { chapterId, transcript } = request.data || {}; if (!validChapterId(chapterId) || typeof transcript !== 'string' || !transcript.trim()) throw new HttpsError('invalid-argument', 'A valid chapter ID and listening transcript are required.'); const db = admin.firestore(); const videoRef = db.collection(VIDEO_COLLECTION).doc(chapterId); const userRef = db.collection('videoGenerationRequests').doc(uid); const [videoSnap, userSnap] = await Promise.all([videoRef.get(), userRef.get()]); const current = videoSnap.data(); if (current?.status === 'completed' || current?.status === 'queued' || current?.status === 'in_progress') return { status: current.status, storagePath: current.storagePath || null }; const lastRequestedAt = userSnap.data()?.lastRequestedAt?.toMillis?.() || 0; if (Date.now() - lastRequestedAt < MIN_REQUEST_INTERVAL_MS) throw new HttpsError('resource-exhausted', 'Please wait a few minutes before starting another video generation.'); await userRef.set({ lastRequestedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true }); const form = new FormData(); form.append('model', 'sora-2'); form.append('seconds', '12'); form.append('size', '720x1280'); form.append('prompt', toVisualPrompt(transcript)); const response = await fetch('https://api.openai.com/v1/videos', { method: 'POST', headers: { Authorization: `Bearer ${openAiApiKey.value()}` }, body: form }); if (!response.ok) { const detail = await response.text(); logger.error('OpenAI video creation failed', { status: response.status, detail }); throw new HttpsError('internal', 'OpenAI could not start the video generation.'); } const video = await response.json(); await videoRef.set({ status: video.status || 'queued', openAiVideoId: video.id, requestedBy: uid, createdAt: admin.firestore.FieldValue.serverTimestamp(), storagePath: null, error: null }, { merge: true }); return { status: video.status || 'queued' }; });
exports.getListeningVideo = onCall({ region: REGION, secrets: [openAiApiKey], timeoutSeconds: 120 }, async (request) => { requireUser(request); const { chapterId } = request.data || {}; if (!validChapterId(chapterId)) throw new HttpsError('invalid-argument', 'A valid chapter ID is required.'); const videoRef = admin.firestore().collection(VIDEO_COLLECTION).doc(chapterId); const snapshot = await videoRef.get(); if (!snapshot.exists) return { status: 'not_started' }; const current = snapshot.data(); if (current.status === 'completed' || !current.openAiVideoId) return current; try { const remote = await getOpenAiVideo(current.openAiVideoId); if (remote.status === 'completed') return { status: 'completed', storagePath: await persistCompletedVideo(chapterId, current.openAiVideoId, remote) }; if (remote.status === 'failed') { await videoRef.set({ status: 'failed', error: remote.error?.message || 'Video generation failed.' }, { merge: true }); return { status: 'failed', error: remote.error?.message || 'Video generation failed.' }; } await videoRef.set({ status: remote.status || 'in_progress' }, { merge: true }); return { status: remote.status || 'in_progress' }; } catch (error) { logger.error('OpenAI video status check failed', error); throw new HttpsError('internal', 'Could not check the video generation status.'); } });

function shuffleItems(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

exports.generateLevelCheckExam = onCall(
  { region: REGION, secrets: [geminiApiKey], timeoutSeconds: 60 },
  async (request) => {
    const uid = requireUser(request);
    const rawLevel = String(request.data?.level || 'N3').toUpperCase();
    if (!['N5', 'N4', 'N3', 'N2', 'N1'].includes(rawLevel)) {
      throw new HttpsError('invalid-argument', 'Level must be one of N5, N4, N3, N2, N1.');
    }

    const db = admin.firestore();
    const [kanjiSnap, vocabSnap] = await Promise.all([
      db.collection('JLPT-matome').doc(rawLevel).collection('kanjilist').limit(150).get(),
      db.collection('JLPT-matome').doc(rawLevel).collection('vocablist').limit(200).get(),
    ]);

    const kanjiSamples = shuffleItems(
      kanjiSnap.docs.map((d) => d.data()).filter((k) => k?.kanji)
    ).slice(0, 20);
    const vocabSamples = shuffleItems(
      vocabSnap.docs.map((d) => d.data()).filter((v) => v?.japanese)
    ).slice(0, 25);

    const kanjiBlock = kanjiSamples
      .map((k) => `- ${k.kanji} (On: ${k.onyomi || '-'}, Kun: ${k.kunyomi || '-'}, Meaning: ${k.meaning || '-'})`)
      .join('\n');
    const vocabBlock = vocabSamples
      .map((v) => `- ${v.japanese} [${v.hiragana || v.romaji || ''}] = ${v.english || ''}`)
      .join('\n');

    const prompt = `You are a Chief Official Exam Writer for JLPT, NAT-TEST, and JFT-Basic.
Author a DIFFICULT, EXAM-AUTHENTIC 20-question 文字・語彙 (Kanji & Vocabulary ONLY) exam for JLPT ${rawLevel}.

STRICT RULES:
1. NO Grammar, NO Reading Passages, NO Listening. ONLY Kanji & Vocabulary.
2. Base every question on the shuffled ${rawLevel} Kanji & Vocabulary list below.
3. Exact 4-section order (20 questions total):
   - Q1-Q5 ("kanji_reading" / "問題1 漢字読み"): Natural Japanese sentence with target Kanji underlined using <u>...</u>. All 4 options MUST be hiragana.
   - Q6-Q10 ("kanji_writing" / "問題2 表記"): Natural Japanese sentence with target hiragana underlined using <u>...</u>. All 4 options MUST contain Kanji.
   - Q11-Q15 ("vocab_context" / "問題3 文脈規定"): Natural Japanese sentence with （　　　） blank.
   - Q16-Q20 ("vocab_usage" / "問題4 言い換え・用法"): Synonym paraphrase (<u>target</u>) or correct sentence usage.
4. Make options genuinely confusing (rendaku/dakuten traps, long-vowel traps, small っ traps, lookalike kanji, near-synonym collocations). Distribute "correct" (1..4) evenly.
5. Every item MUST include a rich HTML "explanation" using <b> and <br/>:
   "<b>【正解】X. (answer)</b><br/><b>【解説】</b>Meaning, reading, and natural English translation.<br/><b>【誤答の罠】</b>Why the tricky distractors are wrong."

SHUFFLED ${rawLevel} KANJI LIST:
${kanjiBlock || `(Use authentic JLPT ${rawLevel} Kanji)`}

SHUFFLED ${rawLevel} VOCABULARY LIST:
${vocabBlock || `(Use authentic JLPT ${rawLevel} Vocabulary)`}

Return ONLY a valid JSON array of 20 objects:
[{"examSection":"kanji_reading|kanji_writing|vocab_context|vocab_usage","typeLabel":"問題1 漢字読み|問題2 表記|問題3 文脈規定|問題4 言い換え・用法","instructions":"...","stem":"...","options":["a","b","c","d"],"correct":1,"explanation":"..."}]`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(geminiApiKey.value())}`;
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
      const detail = await response.text().catch(() => '');
      logger.error('Gemini API error in generateLevelCheckExam', { status: response.status, detail: detail.slice(0, 300) });
      throw new HttpsError('internal', `Gemini API failed (${response.status}).`);
    }

    const payload = await response.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      parsed = JSON.parse(cleaned);
    }

    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.questions) ? parsed.questions : [];
    const validSections = new Set(['kanji_reading', 'kanji_writing', 'vocab_context', 'vocab_usage']);
    const now = Date.now();
    const questions = list
      .filter((q) => q && q.stem && Array.isArray(q.options) && q.options.length === 4)
      .slice(0, 20)
      .map((q, idx) => {
        const sec = validSections.has(q.examSection) ? q.examSection : 'vocab_context';
        const c = Number(q.correct);
        const safeCorrect = c >= 1 && c <= 4 ? c : 1;
        return {
          id: `ai-${rawLevel}-${now}-${idx}`,
          questionNumber: idx + 1,
          level: rawLevel,
          category: sec,
          examSection: sec,
          typeLabel: q.typeLabel || '文字・語彙',
          instructions: q.instructions || '最もよいものを、１・２・３・４から一つ選びなさい。',
          stem: String(q.stem),
          options: q.options.map((o) => String(o).replace(/^[1-4][.．、\s　]+/, '').trim()),
          correct: safeCorrect,
          explanation: q.explanation || `<b>【正解】${safeCorrect}. ${q.options[safeCorrect - 1]}</b>`,
          sourceType: 'ai_generated',
          sourceLabel: `✨ AI Generated (${rawLevel} Kanji & Vocab)`,
          sourceRoute: `/levels/${rawLevel.toLowerCase()}/vocabulary-list`,
        };
      });

    if (questions.length < 10) {
      throw new HttpsError('internal', 'AI returned too few valid questions. Please retry.');
    }

    // Persist the generated set per user in Firestore so they can replay it anytime for $0
    const setId = `ai-${rawLevel.toLowerCase()}-${now}`;
    try {
      await db.collection('users').doc(uid).collection('aiLevelCheckSets').doc(setId).set({
        id: setId,
        level: rawLevel,
        model: GEMINI_MODEL,
        questionCount: questions.length,
        questions,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        createdAtIso: new Date(now).toISOString(),
      });
    } catch (saveErr) {
      logger.warn('Could not persist user AI level check set', { uid, setId, error: saveErr.message });
    }

    return { setId, questions };
  }
);
