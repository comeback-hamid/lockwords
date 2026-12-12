import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { createApp, type KaiScriptStore, type UsersStore } from '../../src/app.js';
import { ENGLISH_SCRIPT, goodScript, isEnglish, SCRIPT_KEYS } from '../../src/kai/script.js';
import { claudeScriptTranslator } from '../../src/llm/claude.js';
import { fixtureScriptTranslator } from '../../src/llm/fixture.js';
import type { ScriptTranslator } from '../../src/llm/translate-script.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

const persian = () => Object.fromEntries(SCRIPT_KEYS.map((k) => [k, `فا ${ENGLISH_SCRIPT[k]}`]));

test('the script has Kai’s fixed lines of the V2 onboarding chat and of the Use it chat', () => {
  expect(ENGLISH_SCRIPT.askName).toBe('I’ll help you learn **{language}** words. What’s your name?');
  expect(ENGLISH_SCRIPT.makingPlan).toBe('Perfect. I’m making your **plan** now… ✨');
  expect(ENGLISH_SCRIPT.useItIntro).toBe('Time to use a word! ✍️');
  // V2 has no chat-language question, no first deck in the chat and no deck ideas as tap answers.
  for (const gone of ['whichLanguage', 'explain1', 'replyPractice', 'picturesReady', 'idea:Ordering food']) expect(ENGLISH_SCRIPT[gone]).toBeUndefined();
  expect(SCRIPT_KEYS.length).toBeGreaterThan(15);
});

test('a translation is good only with every key, its place holders and its bold marks', () => {
  expect(goodScript(persian())).toBe(true);
  const { hi: _hi, ...missing } = persian();
  void _hi;
  expect(goodScript(missing)).toBe(false);
  expect(goodScript({ ...persian(), niceToMeet: 'خوشوقتم! 😊' })).toBe(false); // {name} is gone
  expect(goodScript({ ...persian(), makingPlan: 'دارم برنامه‌ات را می‌سازم ✨' })).toBe(false); // the bold marks are gone
  expect(goodScript({ ...persian(), hi: '' })).toBe(false);
  expect(goodScript(null)).toBe(false);
});

test('English is known by code or name', () => {
  expect(['en', 'English', ' english ', 'en-GB'].map(isEnglish)).toEqual([true, true, true, true]);
  expect(['es', 'Persian', 'Swedish'].map(isEnglish)).toEqual([false, false, false]);
});

// The route
// b20-language-guess (2026-12-12): Persian now comes from its file (src/kai/script-texts/fa.json, test/unit/kai-script-files.test.ts),
// so the tests of the translate-and-keep path below use Swedish, a language with no file (tests replaced: they used Persian).
let t: Awaited<ReturnType<typeof makeTestKeys>>;
let kept: Map<string, Record<string, string>>;
let translate: ReturnType<typeof vi.fn<ScriptTranslator['translate']>>;
let call: (query: string) => Promise<Response>;
const users: UsersStore = { upsert: async (id, isGuest) => ({ id, isGuest, createdAt: new Date() }) };

beforeAll(async () => {
  t = await makeTestKeys();
});
beforeEach(async () => {
  kept = new Map();
  translate = vi.fn<ScriptTranslator['translate']>(async () => persian());
  const store: KaiScriptStore = { get: async (language) => kept.get(language) ?? null, save: async (language, lines) => void kept.set(language, lines) };
  const app = createApp({ keys: t.keys, issuer: ISSUER, users, kaiScripts: store, scriptTranslator: { translate } });
  const headers = { Authorization: `Bearer ${await t.token()}` };
  call = (query) => Promise.resolve(app.request(`/v1/kai/script?${query}`, { headers }));
});

test('English for both: the built-in script, no AI call', async () => {
  const res = await call('native=en&learning=English');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ native: ENGLISH_SCRIPT, learning: ENGLISH_SCRIPT });
  expect(translate).not.toHaveBeenCalled();
});

test('another language is translated once and kept; the second call makes no AI call', async () => {
  const first = (await (await call('native=Swedish&learning=en')).json()) as { native: Record<string, string>; learning: Record<string, string> };
  expect(first.native.hi).toBe('فا Hi! I’m Kai 👋');
  expect(first.learning).toEqual(ENGLISH_SCRIPT);
  expect(translate).toHaveBeenCalledTimes(1);
  expect(translate).toHaveBeenCalledWith('Swedish', ENGLISH_SCRIPT);
  await call('native=swedish&learning=en'); // the same language, typed another way
  expect(translate).toHaveBeenCalledTimes(1);
});

// Replaced 2026-12-03 (the lead's rule after Persian learners got English): one good line is no longer thrown away
// with the bad ones. The old test wanted the whole English script and nothing kept for an answer with one good line.
test('a failed translation: the English script, and nothing is kept. An answer with only some good lines: those are kept, the rest is English', async () => {
  translate.mockRejectedValueOnce(new Error('model down'));
  expect(((await (await call('native=Swedish&learning=en')).json()) as { native: unknown }).native).toEqual(ENGLISH_SCRIPT);
  translate.mockResolvedValueOnce({ askName: 'lost its marks', other: 'not our key' });
  expect(((await (await call('native=Swedish&learning=en')).json()) as { native: unknown }).native).toEqual(ENGLISH_SCRIPT);
  expect(kept.size).toBe(0);
  translate.mockResolvedValueOnce({ hi: 'only one line' });
  expect(((await (await call('native=Swedish&learning=en')).json()) as { native: unknown }).native).toEqual({ ...ENGLISH_SCRIPT, hi: 'only one line' });
  expect(kept.get('swedish')).toEqual({ hi: 'only one line' });
});

test('a missing or too long language name is refused', async () => {
  expect((await call('native=en')).status).toBe(400);
  expect((await call(`native=en&learning=${'x'.repeat(41)}`)).status).toBe(400);
});

test('the stand-in translator returns the English lines; the Claude one reads a JSON map and refuses a bad answer', async () => {
  expect(await fixtureScriptTranslator.translate('Persian', ENGLISH_SCRIPT)).toEqual(ENGLISH_SCRIPT);
  const fakeFetch = (text: string) => (async () => new Response(JSON.stringify({ content: [{ type: 'text', text }] }), { status: 200 })) as unknown as typeof fetch;
  expect(await claudeScriptTranslator('k', fakeFetch(JSON.stringify({ lines: persian() }))).translate('Persian', ENGLISH_SCRIPT)).toEqual(persian());
  await expect(claudeScriptTranslator('k', fakeFetch('{"lines": "no"}')).translate('Persian', ENGLISH_SCRIPT)).rejects.toThrow();
});

test('the app’s built-in English lines are the same as the server’s', async () => {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(new URL('../../../mobile/src/onboarding/kai-script.ts', import.meta.url), 'utf8');
  const lines = Object.entries(ENGLISH_SCRIPT).filter(([key]) => !key.startsWith('idea:'));
  // The app writes {language} as a template slot in the opening line.
  const missing = lines.filter(([, text]) => !app.includes(text) && !app.includes(text.replace('{language}', '${language}'))).map(([key]) => key);
  expect(missing).toEqual([]);
});

// V2 join, 2026-12-02: the app asks for the script early (when the language is picked) and the chat asks again.
test('two calls for the same language at the same time make one AI call', async () => {
  let done: (lines: Record<string, string>) => void = () => {};
  translate.mockImplementationOnce(() => new Promise((resolve) => (done = resolve)));
  const both = Promise.all([call('native=Swedish&learning=en'), call('native=swedish&learning=en')]);
  // Wait until the one AI call has really started (a fixed 20 ms was too short on a busy Mac: `done` was not set yet).
  await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(1), { timeout: 15_000 });
  await new Promise((resolve) => setTimeout(resolve, 20)); // the second request reaches the same wait
  done(persian());
  const [a, b] = await both;
  expect(((await a.json()) as { native: Record<string, string> }).native.hi).toBe('فا Hi! I’m Kai 👋');
  expect(((await b.json()) as { native: Record<string, string> }).native.hi).toBe('فا Hi! I’m Kai 👋');
  expect(translate).toHaveBeenCalledTimes(1);
});
