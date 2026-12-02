import { expect, test } from 'vitest';
import { ENGLISH_SCRIPT, goodScript } from '../../src/kai/script.js';
import { claudeScriptTranslator } from '../../src/llm/claude.js';

// Found by the V2 join walk (2026-12-02): the model dropped the ** marks of two lines in Persian, the route's check
// then refused the whole script, and a brand-new learner got Kai's lines in English only.
const answer = (lines: Record<string, string>) => new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ lines }) }] }), { status: 200 });
const translated = () => Object.fromEntries(Object.entries(ENGLISH_SCRIPT).map(([k, v]) => [k, `فا ${v}`]));

test('lines that lost their bold marks are asked for once more, and only those lines', async () => {
  const prompts: string[] = [];
  const replies = [{ ...translated(), askJob: 'کارت چیست؟ 💼' }, { askJob: 'کارت **چیست**؟ 💼' }];
  const fetchFn = (async (_url: unknown, init?: { body?: unknown }) => {
    prompts.push(String(init?.body));
    return answer(replies.shift()!);
  }) as unknown as typeof fetch;
  const lines = await claudeScriptTranslator('key', fetchFn).translate('Persian', ENGLISH_SCRIPT);
  expect(prompts).toHaveLength(2);
  expect(prompts[1]).toContain('askJob');
  expect(prompts[1]).not.toContain('askName');
  expect(lines.askJob).toBe('کارت **چیست**؟ 💼');
  expect(goodScript(lines)).toBe(true);
});

test('a good first answer makes one call', async () => {
  let calls = 0;
  const fetchFn = (async () => (calls++, answer(translated()))) as unknown as typeof fetch;
  await claudeScriptTranslator('key', fetchFn).translate('Persian', ENGLISH_SCRIPT);
  expect(calls).toBe(1);
});

test('a failed second call keeps the first answer (the route then decides)', async () => {
  const first = { ...translated(), askJob: 'کارت چیست؟ 💼' };
  let calls = 0;
  const fetchFn = (async () => (calls++ === 0 ? answer(first) : new Response('no', { status: 500 }))) as unknown as typeof fetch;
  expect(await claudeScriptTranslator('key', fetchFn).translate('Persian', ENGLISH_SCRIPT)).toEqual(first);
});
