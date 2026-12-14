import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { generateKeyPairSync, sign as signBytes } from 'node:crypto';
import worker from './worker.js';

const FIREBASE_PROJECT_ID = 'study-planner-40bc8';
const FIREBASE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const firebasePublicJwk = {
  ...publicKey.export({ format: 'jwk' }),
  kid: 'test-key',
  alg: 'RS256',
  use: 'sig',
};

function encodeBase64Url(value) {
  return Buffer.from(value).toString('base64url');
}

function makeFirebaseToken(overrides = {}) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const header = encodeBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'test-key' }));
  const claims = encodeBase64Url(JSON.stringify({
    aud: FIREBASE_PROJECT_ID,
    iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    sub: 'test-user',
    iat: nowSeconds,
    exp: nowSeconds + 3600,
    auth_time: nowSeconds,
    ...overrides,
  }));
  const signedContent = `${header}.${claims}`;
  const signature = signBytes('RSA-SHA256', Buffer.from(signedContent), privateKey).toString('base64url');
  return `${signedContent}.${signature}`;
}

const kanjiSamples = [{
  kanji: '学',
  wordExamples: [
    { japanese: '学校', hiragana: 'がっこう', english: 'school' },
    { japanese: '学生', hiragana: 'がくせい', english: 'student' },
    { japanese: '大学', hiragana: 'だいがく', english: 'university' },
    { japanese: '先生', hiragana: 'せんせい', english: 'teacher' },
    { japanese: '図書館', hiragana: 'としょかん', english: 'library' },
    { japanese: '会社', hiragana: 'かいしゃ', english: 'company' },
    { japanese: '電車', hiragana: 'でんしゃ', english: 'train' },
    { japanese: '文化', hiragana: 'ぶんか', english: 'culture' },
    { japanese: '経験', hiragana: 'けいけん', english: 'experience' },
    { japanese: '旅行', hiragana: 'りょこう', english: 'travel' },
  ],
}];

function makeQuestions() {
  const compounds = kanjiSamples[0].wordExamples;

  return Array.from({ length: 20 }, (_, index) => {
    let examSection;
    let stem = `question ${index + 1}`;
    let correctOption;
    let distractors;

    if (index < 10) {
      examSection = index < 5 ? 'kanji_reading' : 'kanji_writing';
      const compoundIndex = index;
      const compound = compounds[compoundIndex];
      const wrongCompounds = compounds.filter((_, otherIndex) => otherIndex !== compoundIndex).slice(0, 3);
      if (examSection === 'kanji_reading') {
        stem = `Sentence with <u>${compound.japanese}</u>.`;
        correctOption = compound.hiragana;
        distractors = wrongCompounds.map((wrong) => wrong.hiragana);
      } else {
        stem = `Sentence with <u>${compound.hiragana}</u>.`;
        correctOption = compound.japanese;
        distractors = wrongCompounds.map((wrong) => wrong.japanese);
      }
    } else {
      examSection = index < 15 ? 'vocab_context' : 'vocab_usage';
      correctOption = `answer-${index}`;
      distractors = [`wrong-a-${index}`, `wrong-b-${index}`, `wrong-c-${index}`];
    }

    return { examSection, stem, correctOption, distractors, explanation: 'explanation' };
  });
}

async function runWorker(questions, randomValues, options = {}) {
  const originalFetch = globalThis.fetch;
  const originalRandom = Math.random;
  let prompt = '';
  const prompts = [];
  let geminiCalls = 0;
  let randomIndex = 0;
  if (randomValues) {
    Math.random = () => randomValues[randomIndex++ % randomValues.length];
  }
  globalThis.fetch = async (url, fetchOptions) => {
    if (String(url) === FIREBASE_JWKS_URL) {
      return new Response(JSON.stringify({ keys: [firebasePublicJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
      });
    }

    geminiCalls += 1;
    const requestBody = JSON.parse(fetchOptions.body);
    prompt = requestBody.contents[0].parts[0].text;
    prompts.push(prompt);
    const generatedQuestions = options.geminiResponses?.[geminiCalls - 1] || questions;
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(generatedQuestions) }] } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const headers = { Origin: options.origin || 'http://localhost:5173', 'Content-Type': 'application/json' };
    if (options.token !== null) headers.Authorization = `Bearer ${options.token || makeFirebaseToken()}`;
    const request = new Request('http://localhost:5173/api/generate-level-check', {
      method: 'POST',
      headers,
      body: JSON.stringify({ level: 'N3', kanjiSamples }),
    });
    return {
      response: await worker.fetch(request, {
        GEMINI_API_KEY: 'test-only',
        FIREBASE_PROJECT_ID,
      }),
      prompt: prompts[0] || prompt,
      prompts,
      geminiCalls,
    };
  } finally {
    globalThis.fetch = originalFetch;
    Math.random = originalRandom;
  }
}

test('requires a valid Firebase sign-in before calling Gemini', async () => {
  const { response, geminiCalls } = await runWorker(makeQuestions(), null, { token: null });
  const payload = await response.json();

  assert.equal(response.status, 401);
  assert.match(payload.error, /Sign in is required/);
  assert.equal(geminiCalls, 0);
});

test('rejects a Firebase token issued for a different project', async () => {
  const { response, geminiCalls } = await runWorker(makeQuestions(), null, {
    token: makeFirebaseToken({ aud: 'another-project' }),
  });

  assert.equal(response.status, 401);
  assert.equal(geminiCalls, 0);
});

test('rejects generated exams with Unicode-equivalent repeated options', async () => {
  const questions = makeQuestions();
  questions[0].correctOption = 'ガッコウ';
  questions[0].distractors = ['\uff76\uff9e\uff6f\uff7a\uff73', 'a', 'b'];

  const { response } = await runWorker(questions);
  const payload = await response.json();

  assert.equal(response.status, 502);
  assert.match(payload.error, /20 valid questions in the required four-section order/);
});

test('removes exact repeated distractors while keeping a complete exam', async () => {
  const questions = makeQuestions();
  questions[10].correctOption = 'answer';
  questions[10].distractors = ['same', 'same', 'other', 'last'];

  const { response } = await runWorker(questions);
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.questions.length, 20);
  for (const question of payload.questions) {
    assert.equal(new Set(question.options).size, 4);
  }
});

test('grounds kanji reading and writing targets in listed compound words', async () => {
  const questions = makeQuestions();
  const { response, prompt, geminiCalls } = await runWorker(questions);
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(geminiCalls, 1);
  assert.match(prompt, /Compound words from this list: 学校 \[がっこう\] = school/);
  assert.match(prompt, /Q1-Q10 MUST use 10 different compound words/);
  assert.equal(payload.questions.length, 20);
});

test('shuffles correct answers across option positions and keeps the answer index aligned', async () => {
  const questions = makeQuestions();
  const randomValues = Array.from({ length: 120 }, (_, index) => ((index * 17) % 97) / 97);
  const { response } = await runWorker(questions, randomValues);
  const payload = await response.json();

  assert.equal(response.status, 200);
  const correctPositions = payload.questions.map((question) => {
    assert.equal(question.options[question.correct - 1], question.correctOption);
    return question.correct;
  });
  assert.equal(new Set(correctPositions).size, 4);
});

test('rejects kanji questions whose target compound is absent from the list', async () => {
  const questions = makeQuestions();
  questions[0].stem = '毎日、<u>校庭</u>で遊びます。';
  questions[0].correctOption = 'こうてい';

  const { response } = await runWorker(questions);
  const payload = await response.json();

  assert.equal(response.status, 502);
  assert.match(payload.error, /20 valid questions in the required four-section order/);
});

test('regenerates once after a validation failure without relaxing the exam checks', async () => {
  const invalidQuestions = makeQuestions();
  invalidQuestions[0].stem = '毎日、<u>校庭</u>で遊びます。';
  invalidQuestions[0].correctOption = 'こうてい';
  const validQuestions = makeQuestions();

  const { response, prompts, geminiCalls } = await runWorker(invalidQuestions, null, {
    geminiResponses: [invalidQuestions, validQuestions],
  });
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(geminiCalls, 2);
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /VALIDATION CORRECTION/);
  assert.equal(payload.questions.length, 20);
});

test('stops after one retry when generated questions still fail validation', async () => {
  const invalidQuestions = makeQuestions();
  invalidQuestions[0].stem = '毎日、<u>校庭</u>で遊びます。';
  invalidQuestions[0].correctOption = 'こうてい';

  const { response, geminiCalls } = await runWorker(invalidQuestions);
  const payload = await response.json();

  assert.equal(response.status, 502);
  assert.equal(geminiCalls, 2);
  assert.match(payload.error, /20 valid questions in the required four-section order/);
});

test('requires distinct listed compounds across kanji reading and writing questions', async () => {
  const questions = makeQuestions();
  questions[5].stem = '昨日、<u>がっこう</u>へ行きました。';
  questions[5].correctOption = '学校';

  const { response } = await runWorker(questions);
  const payload = await response.json();

  assert.equal(response.status, 502);
  assert.match(payload.error, /20 valid questions in the required four-section order/);
});
