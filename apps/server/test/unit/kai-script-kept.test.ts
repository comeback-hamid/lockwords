import { expect, test, vi } from 'vitest';

import { ENGLISH_SCRIPT, goodLines, SCRIPT_KEYS, scriptReader } from '../../src/kai/script.js';
import { claudeScriptTranslator } from '../../src/llm/claude.js';

// Found by the V2 join walk (2026-12-03): the script grew from 19 to 35 keys. The kept Persian copy (19 keys) was
// thrown away as "not good", the new translation of all 35 lines was cut off by the model's answer limit, and a
// Persian learner got every fixed line of Kai in English, on every request.
// The rules now: a kept line is always used. Only the missing lines are translated, and what comes back good is kept.
// b20-language-guess (2026-12-12): Persian now comes from its file, so these tests use Swedish, a language with no file
// (tests replaced: they read 'Persian'). The fake lines stay Persian text; only the language name changed.
const fa = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, `فا ${ENGLISH_SCRIPT[k]}`]));
const OLD_KEYS = SCRIPT_KEYS.slice(0, 19); // the script as it was kept on 2 Dec
const NEW_KEYS = SCRIPT_KEYS.slice(19);
const pick = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, ENGLISH_SCRIPT[k]!]));

type Translate = (language: string, english: Record<string, string>) => Promise<Record<string, string>>;
function setup(keptLines: Record<string, string> | null, translate: Translate, waitMs?: number) {
  const kept = new Map<string, Record<string, string>>(keptLines ? [['swedish', keptLines]] : []);
  const spy = vi.fn(translate);
  const saves: Record<string, string>[] = [];
  const read = scriptReader({ kaiScripts: { get: async (l) => kept.get(l) ?? null, save: async (l, lines) => (saves.push(lines), void kept.set(l, lines)) }, scriptTranslator: { translate: spy } }, { waitMs });
  return { kept, spy, saves, read };
}

test('a kept script that misses keys: the kept lines are used, only the missing lines are translated, and the full script is kept', async () => {
  const old = Object.fromEntries(OLD_KEYS.map((k) => [k, `قدیمی ${ENGLISH_SCRIPT[k]}`]));
  // The model may answer with more than it was asked for: a kept line is never replaced.
  const s = setup(old, async () => fa(SCRIPT_KEYS));
  const first = await s.read('Swedish');
  expect(s.spy).toHaveBeenCalledTimes(1);
  expect(s.spy).toHaveBeenCalledWith('Swedish', pick(NEW_KEYS));
  expect(first).toEqual({ ...old, ...fa(NEW_KEYS) });
  expect(s.kept.get('swedish')).toEqual({ ...old, ...fa(NEW_KEYS) });
  // The second request reads the kept copy: no AI call.
  expect(await s.read('swedish')).toEqual({ ...old, ...fa(NEW_KEYS) });
  expect(s.spy).toHaveBeenCalledTimes(1);
});

test('the translation of the missing lines fails: the kept lines stay in the learner’s language, only the new lines are English, and the next request tries again', async () => {
  const old = fa(OLD_KEYS);
  let fail = true;
  const s = setup(old, async (_l, english) => {
    if (fail) throw new Error('model down');
    return fa(Object.keys(english));
  });
  const first = await s.read('Swedish');
  expect(first).toEqual({ ...old, ...pick(NEW_KEYS) });
  expect(first.hi).toBe('فا Hi! I’m Kai 👋');
  expect(s.kept.get('swedish')).toEqual(old); // the kept copy is not touched
  fail = false;
  expect(await s.read('Swedish')).toEqual(fa(SCRIPT_KEYS));
  expect(s.kept.get('swedish')).toEqual(fa(SCRIPT_KEYS));
});

test('some new lines come back bad or not at all: the good ones are kept, and the next request asks only for the rest', async () => {
  const [lostMarks, notThere, ...fine] = ['noticeEasyAsk', 'noticeNo', ...NEW_KEYS.filter((k) => k !== 'noticeEasyAsk' && k !== 'noticeNo')];
  const asked: string[][] = [];
  let round = 0;
  const s = setup(fa(OLD_KEYS), async (_l, english) => {
    asked.push(Object.keys(english));
    if (round++ > 0) return fa(Object.keys(english));
    return { ...fa(fine), [lostMarks!]: 'بدون ستاره' }; // noticeEasyAsk lost its ** marks; noticeNo is missing
  });
  const first = await s.read('Swedish');
  expect(first).toEqual({ ...fa(OLD_KEYS), ...fa(fine), ...pick([lostMarks!, notThere!]) });
  expect(Object.keys(s.kept.get('swedish')!).sort()).toEqual([...OLD_KEYS, ...fine].sort());
  expect(await s.read('Swedish')).toEqual(fa(SCRIPT_KEYS));
  expect(asked[1]!.sort()).toEqual([lostMarks, notThere].sort());
  expect(s.kept.get('swedish')).toEqual(fa(SCRIPT_KEYS));
});

test('a kept line that is not good (it lost its marks, or it is not one of our keys) counts as missing', async () => {
  const s = setup({ ...fa(OLD_KEYS), askName: 'اسمت چیست؟', old: 'a key from an older script' }, async (_l, english) => fa(Object.keys(english)));
  expect(await s.read('Swedish')).toEqual(fa(SCRIPT_KEYS));
  expect(Object.keys(s.spy.mock.calls[0]![1]).sort()).toEqual(['askName', ...NEW_KEYS].sort());
  expect(Object.keys(s.kept.get('swedish')!)).not.toContain('old');
});

test('the learner does not wait for a slow translation of new lines: the kept lines now, the rest in English for this one request, and the full script is kept when it is ready', async () => {
  let done: () => void = () => {};
  const s = setup(fa(OLD_KEYS), (_l, english) => new Promise((resolve) => (done = () => resolve(fa(Object.keys(english))))), 30);
  const first = await s.read('Swedish');
  expect(first).toEqual({ ...fa(OLD_KEYS), ...pick(NEW_KEYS) });
  // A second request while the translation still runs shares it: one AI call.
  const second = s.read('Swedish');
  await new Promise((r) => setTimeout(r, 5));
  expect(s.spy).toHaveBeenCalledTimes(1);
  done();
  expect(await second).toEqual(fa(SCRIPT_KEYS));
  expect(s.kept.get('swedish')).toEqual(fa(SCRIPT_KEYS));
  expect(await s.read('Swedish')).toEqual(fa(SCRIPT_KEYS));
  expect(s.spy).toHaveBeenCalledTimes(1);
});

test('a language with nothing kept waits for its translation (there is nothing to show meanwhile)', async () => {
  const s = setup(null, (_l, english) => new Promise((resolve) => setTimeout(() => resolve(fa(Object.keys(english))), 60)), 10);
  expect(await s.read('Swedish')).toEqual(fa(SCRIPT_KEYS));
  expect(s.spy).toHaveBeenCalledWith('Swedish', ENGLISH_SCRIPT);
});

test('a save that fails does not take the translated lines away from this request', async () => {
  const spy = vi.fn(async (_l: string, english: Record<string, string>) => fa(Object.keys(english)));
  const read = scriptReader({ kaiScripts: { get: async () => fa(OLD_KEYS), save: async () => Promise.reject(new Error('database down')) }, scriptTranslator: { translate: spy } });
  expect(await read('Swedish')).toEqual(fa(SCRIPT_KEYS));
});

test('two servers fill the same language at once: a save never drops a line the other one kept meanwhile', async () => {
  const s = setup(fa(OLD_KEYS), async (_l, english) => {
    // Another server kept `noticeNo` while this translation ran.
    s.kept.set('swedish', { ...s.kept.get('swedish')!, noticeNo: 'نه، خوب است' });
    return fa(Object.keys(english).filter((k) => k !== 'noticeNo'));
  });
  await s.read('Swedish');
  expect(s.kept.get('swedish')!.noticeNo).toBe('نه، خوب است');
  expect(Object.keys(s.kept.get('swedish')!).sort()).toEqual([...SCRIPT_KEYS].sort());
});

test('goodLines: the lines of our keys that are good, trimmed', () => {
  expect(goodLines(null)).toEqual({});
  expect(goodLines('text')).toEqual({});
  expect(goodLines({ hi: ' سلام 👋 ', askName: 'no marks', other: 'x', backName: '', niceToMeet: 'x'.repeat(201) })).toEqual({ hi: 'سلام 👋' });
});

// The real cause of 2026-12-03: 35 lines did not fit in the answer limit of 2,000 tokens (the model also thinks inside
// that limit), so the JSON was cut in the middle.
test('the Claude translator (Claude Fable, the strongest model) leaves room for a long script: a large answer limit, and a cut answer is an error', async () => {
  const bodies: { model: string; max_tokens: number; thinking?: unknown; output_config?: unknown }[] = [];
  const answer = (stop: string) =>
    (async (_url: unknown, init?: { body?: unknown }) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ stop_reason: stop, content: [{ type: 'text', text: JSON.stringify({ lines: fa(SCRIPT_KEYS) }) }] }), { status: 200 });
    }) as unknown as typeof fetch;
  await claudeScriptTranslator('key', answer('end_turn')).translate('Persian', ENGLISH_SCRIPT);
  expect(bodies[0]!.max_tokens).toBeGreaterThanOrEqual(8000);
  expect(bodies[0]!.model).toBe('claude-fable-5-2');
  expect(bodies[0]!.thinking).toBeUndefined();
  expect(bodies[0]!.output_config).toEqual({ effort: 'low' });
  await expect(claudeScriptTranslator('key', answer('max_tokens')).translate('Persian', ENGLISH_SCRIPT)).rejects.toThrow('cut off');
});
