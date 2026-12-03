import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

import { createApp } from '../../src/app.js';
import { createDb } from '../../src/db/client.js';
import { createKaiScriptStore } from '../../src/db/kai-scripts.js';
import { createUsersStore } from '../../src/db/users.js';
import { loadEnv } from '../../src/env.js';
import { ENGLISH_SCRIPT, SCRIPT_KEYS } from '../../src/kai/script.js';
import type { ScriptTranslator } from '../../src/llm/translate-script.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
const { db, pool } = createDb(env.DATABASE_URL);
const language = `testish-${crypto.randomUUID().slice(0, 8)}`; // a language no other run has kept
const translated = Object.fromEntries(SCRIPT_KEYS.map((k) => [k, `T ${ENGLISH_SCRIPT[k]}`]));
const translate = vi.fn<ScriptTranslator['translate']>(async () => ({ ...translated, extra: 'not one of our keys' }));
let call: (query: string) => Promise<Response>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const app = createApp({ keys: t.keys, issuer: ISSUER, users: createUsersStore(db), kaiScripts: createKaiScriptStore(db), scriptTranslator: { translate } });
  const headers = { Authorization: `Bearer ${await t.token()}` };
  call = (query) => Promise.resolve(app.request(`/v1/kai/script?${query}`, { headers }));
});
afterAll(async () => {
  await db.execute(sql`delete from kai_scripts where language = ${language}`);
  await pool.end();
});

test('a language is translated once, kept with only our keys, and read from the database after that', async () => {
  const first = (await (await call(`native=${language}&learning=en`)).json()) as { native: Record<string, string> };
  expect(first.native).toEqual(translated);
  const kept = (await db.execute(sql`select lines from kai_scripts where language = ${language}`)).rows[0]!.lines as Record<string, string>;
  expect(kept).toEqual(translated);
  expect(Object.keys(kept)).not.toContain('extra');
  const second = (await (await call(`native=en&learning=${language.toUpperCase()}`)).json()) as { learning: Record<string, string> };
  expect(second.learning).toEqual(translated);
  expect(translate).toHaveBeenCalledTimes(1);
});

test('a kept copy from before a new key was added is translated again once, and the new copy is kept', async () => {
  const old = `${language}-old`;
  const { hi: _hi, ...stale } = translated;
  void _hi;
  await db.execute(sql`insert into kai_scripts (language, lines) values (${old}, ${JSON.stringify(stale)}::jsonb)`);
  try {
    const before = translate.mock.calls.length;
    for (let i = 0; i < 2; i++) expect(((await (await call(`native=${old}&learning=en`)).json()) as { native: Record<string, string> }).native).toEqual(translated);
    expect(translate.mock.calls.length - before).toBe(1);
    expect((await db.execute(sql`select lines from kai_scripts where language = ${old}`)).rows[0]!.lines).toEqual(translated);
  } finally {
    await db.execute(sql`delete from kai_scripts where language = ${old}`);
  }
});

// 2026-12-03: the kept rows of 2 Dec have 19 keys, the script has more now. A kept line is never lost.
test('an old kept copy with only some keys: its lines are used when the translation fails, and the row gets every key when it works', async () => {
  const old = `${language}-part`;
  const part = Object.fromEntries(SCRIPT_KEYS.slice(0, 19).map((k) => [k, `OLD ${ENGLISH_SCRIPT[k]}`]));
  const rest = SCRIPT_KEYS.slice(19);
  await db.execute(sql`insert into kai_scripts (language, lines) values (${old}, ${JSON.stringify(part)}::jsonb)`);
  const row = async () => (await db.execute(sql`select lines from kai_scripts where language = ${old}`)).rows[0]!.lines as Record<string, string>;
  const read = async () => ((await (await call(`native=${old}&learning=en`)).json()) as { native: Record<string, string> }).native;
  try {
    translate.mockRejectedValueOnce(new Error('model down'));
    expect(await read()).toEqual({ ...ENGLISH_SCRIPT, ...part });
    expect(await row()).toEqual(part);
    const before = translate.mock.calls.length;
    const full = { ...part, ...Object.fromEntries(rest.map((k) => [k, translated[k]!])) };
    expect(await read()).toEqual(full);
    expect(Object.keys(translate.mock.calls[before]![1])).toEqual(rest); // only the missing lines were asked for
    expect(await row()).toEqual(full);
    expect(await read()).toEqual(full);
    expect(translate.mock.calls.length - before).toBe(1);
  } finally {
    await db.execute(sql`delete from kai_scripts where language = ${old}`);
  }
});
