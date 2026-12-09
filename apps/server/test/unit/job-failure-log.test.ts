import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import type { LearnerPlanStore } from '../../src/db/plan.js';
import { logFailure } from '../../src/log.js';
import { prepareDeck } from '../../src/plan/prepare.js';

// Code review 2026-12-02 (docs/v2/code-review.md, J3): a background job that fails leaves one log line, so a model
// that keeps failing on the live server can be seen. The line says what failed, for which id, and the error's
// message (cut short). Never a prompt, a profile field, a token or an email.
let lines: unknown[][] = [];
beforeEach(() => {
  process.env.LOG_JOB_FAILURES = '1'; // tests are quiet unless they ask
  lines = [];
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => void lines.push(args));
});
afterEach(() => {
  delete process.env.LOG_JOB_FAILURES;
  vi.restoreAllMocks();
});

test('logFailure writes what failed, the id and a short message', () => {
  logFailure('prepare-deck', 'deck-1', new Error('x'.repeat(1000)));
  expect(lines).toHaveLength(1);
  const [what, id, message] = lines[0] as [string, string, string];
  expect([what, id]).toEqual(['job failed: prepare-deck', 'deck-1']);
  expect(message.length).toBeLessThanOrEqual(300);
});

test('a deck whose preparation fails leaves one line with its id', async () => {
  const learner = { learningLanguage: 'en', nativeLanguage: 'es', level: 'some_basics', knownWords: 1800, cefr: 'A2', goal: 'travel', goalOther: null, exam: null, wordsPerDay: 10, name: 'Maya', occupation: null, targetDate: null, targetNote: null, firstWords: null };
  const plan = {
    learner: async () => learner,
    words: async () => ({ title: 'Deck 1', situation: null, cards: [{ id: 'c1', word: 'hello', kind: 'word' }] }),
    release: async () => {},
  } as unknown as LearnerPlanStore;
  const ok = await prepareDeck({ plan, contentMaker: { content: async () => Promise.reject(new Error('model down')) }, checkMaker: { checks: async () => [] } }, 'user-1', 'deck-9');
  expect(ok).toBe(false);
  expect(lines).toEqual([['job failed: prepare-deck', 'deck-9', 'model down']]);
  expect(JSON.stringify(lines)).not.toContain('Maya');
});

// Build 12, item 92 (Hamid, 2026-12-09): an AI call that fails while the learner waits is logged too, not only a job.
test('logAiFailure writes what failed, the learner id and a short message', async () => {
  const { logAiFailure } = await import('../../src/log.js');
  logAiFailure('transcribe', 'user-1', new Error('credit_balance_exhausted ' + 'x'.repeat(1000)));
  expect(lines).toHaveLength(1);
  const [what, id, message] = lines[0] as [string, string, string];
  expect([what, id]).toEqual(['ai failed: transcribe', 'user-1']);
  expect(message.startsWith('credit_balance_exhausted')).toBe(true);
  expect(message.length).toBeLessThanOrEqual(300);
});

test('the mic: a failed speech-to-text call answers 502 and leaves one line with the learner id, never the sound', async () => {
  const { OpenAPIHono } = await import('@hono/zod-openapi');
  const { transcribeRoutes } = await import('../../src/routes/transcribe.js');
  const app = new OpenAPIHono<{ Variables: { user: { id: string } } }>()
    .use('*', async (c, next) => (c.set('user', { id: 'u1' }), next()))
    .route('/v1', transcribeRoutes({ transcribe: async () => Promise.reject(new Error('openai 429')) }));
  const audio = Buffer.from('secret sound').toString('base64');
  const res = await app.request('/v1/transcribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio, format: 'm4a' }) });
  expect(res.status).toBe(502);
  expect(lines).toEqual([['ai failed: transcribe', 'u1', 'openai 429']]);
  expect(JSON.stringify(lines)).not.toContain(audio);
});
