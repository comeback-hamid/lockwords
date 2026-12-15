import en from '@/i18n/en.json';
import languages from '@/i18n/languages.json';
import fa from '@/i18n/locales/fa.json';

import { approvedCodes, kaiLineProblem, missingNotes, notesFor, pinnedProblems, screenOf } from '../scripts/i18n/check';
import { creditCheck } from '../scripts/i18n/credit';
import notesFile from '../scripts/i18n/notes.json';
import { appTextsCsv } from '../scripts/i18n/table';

// b20-language-guess, group 3 (Hamid, 2026-12-12): every text has a "where it shows" note, approved languages get the
// reviewed pipeline (gpt-6.2-astra writes, Claude Fable checks), Hamid's own Persian lines never change, the OpenAI
// key's credit is checked before any model call, and one table (docs/app-texts.csv) holds every text.
const kaiEn: Record<string, string> = require('../../server/src/kai/script-texts/en.json');

describe('notes', () => {
  it('fails on a key with no note of its own; a plural key needs one note for its base', () => {
    const sample = { 'a.title': 'Title', 'a.go': 'Go', 'a.left_one': '{count} left', 'a.left_other': '{count} left' };
    expect(missingNotes(sample, { a: 'Screen A', 'a.title': 'The title', 'a.left': 'Words left' })).toEqual([{ key: 'a.go', problem: 'has no "where it shows" note in scripts/i18n/notes.json' }]);
  });

  it('every app text and every Kai line has its own note, and every key is on a screen with a paragraph', () => {
    expect(missingNotes(en, notesFile.notes)).toEqual([]);
    expect(missingNotes(Object.fromEntries(Object.keys(kaiEn).map((k) => [`kai.script.${k}`, kaiEn[k]!])), notesFile.notes)).toEqual([]);
    const off = Object.keys(en).filter((key) => !screenOf(key, notesFile.screens));
    expect(off).toEqual([]);
    expect(screenOf('kai.script.hi', notesFile.screens)).toBe('kai.script');
  });

  it('gives the notes of a key from the widest to its own', () => {
    expect(notesFor('a.b.c', { a: 'one', 'a.b.c': 'three', x: 'no' })).toEqual(['one', 'three']);
  });
});

describe('approved languages and pinned texts', () => {
  it('only Persian is approved for now (the others wait for Hamid’s yes on Persian)', () => {
    expect(approvedCodes(languages)).toEqual(['fa']);
  });

  // 2026-12-14 (Hamid: "Everything should be consistent in all languages."): the promise title is pinned too, as a statement.
  it('Hamid’s Persian lines are pinned, and a change to one of them is a problem', () => {
    const pinned = notesFile.pinned.fa as Record<string, string>;
    expect(pinned).toEqual({ 'onboarding.appLanguage.title': 'میخوای به {language} ادامه بدیم؟', 'onboarding.appLanguage.keep': 'به {language} ادامه بدیم', 'onboarding.appLanguage.switch': 'سوییچ کنیم به {language}', 'onboarding.promise.title': 'هر روز 2 دقیقه بیا تمرین',
      // paywall-v3 (Hamid, 2026-12-14: "Yes, final")
      'paywall.headline': 'بیا کاری کنیم این کلمه‌ها یادت بمونن',
      'paywall.line.lockScreen': 'کلمه‌ها رو روی صفحهٔ قفل مرور کن',
      'paywall.line.plan': 'یه برنامه فقط برای تو',
      'paywall.line.words': 'کلمه‌هایی یاد بگیر که به کارت میان',
      'paywall.line.time': 'درست قبل از اینکه یادت بره، مرور کن',
      'paywall.price': '{days} روز رایگان، بعدش سالی {price}',
      'paywall.remind.headline': 'قبل از اینکه دوره‌ی رایگانت تموم شه، بهت یادآوری می‌کنیم',
      'paywall.today.line': 'همه‌چی باز می‌شه. هر چقدر دلت می‌خواد تمرین کن.',
      'paywall.remindDay.line': 'از قبل بهت یادآوری می‌کنیم که غافلگیر نشی.',
      'paywall.endDay.line': 'اشتراک یک‌ساله‌ت شروع می‌شه: {price}. قبلش هر وقت خواستی، با یه کلیک لغوش کن.',
      'paywall.switch': 'قبل از اینکه تموم شه، یادم بنداز',
      'paywall.startWeek': 'هفته‌ی رایگانم رو شروع کنم',
      'paywall.quote.minaWho': 'یی‌تینگ · تایوان 🇹🇼', // Hamid, 2026-12-15
    });
    expect(pinned['onboarding.promise.title']).not.toMatch(/[؟?]/); // a promise is a statement, never a question
    expect(pinnedProblems('fa', fa, notesFile.pinned)).toEqual([]);
    expect(pinnedProblems('fa', { ...fa, 'onboarding.appLanguage.keep': 'به {language} ادامه می‌دیم' }, notesFile.pinned)).toEqual([{ key: 'onboarding.appLanguage.keep', problem: 'is one of Hamid’s own lines (pinned in scripts/i18n/notes.json) and was changed' }]);
    expect(pinnedProblems('ar', {}, notesFile.pinned)).toEqual([]);
  });
});

describe('Kai’s lines', () => {
  it('a line must keep its slots and its **bold** marks, and stay short', () => {
    expect(kaiLineProblem('Hi, **{name}**!', 'سلام **{name}**!')).toBeNull();
    expect(kaiLineProblem('Hi, **{name}**!', 'سلام {name}!')).toContain('bold');
    expect(kaiLineProblem('Hi, **{name}**!', 'سلام **دوست**!')).toContain('{name}');
    expect(kaiLineProblem('Hi', ' ')).toContain('empty');
    expect(kaiLineProblem('Hi', 'x'.repeat(201))).toContain('long');
  });
});

describe('the OpenAI credit check (before any model call)', () => {
  const answer = (status: number, body: unknown) => jest.fn(async () => new Response(JSON.stringify(body), { status }));

  it('stops on a key with no credit, and says so', async () => {
    const fetchFn = answer(429, { error: { code: 'insufficient_quota', message: 'You exceeded your current quota' } });
    const result = await creditCheck('key', fetchFn as unknown as typeof fetch);
    expect(result).toEqual({ ok: false, message: expect.stringContaining('no credit') });
    expect(result.message).toContain('Tell Hamid');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(JSON.parse((fetchFn.mock.calls[0] as unknown as [string, { body: string }])[1].body).model).toBe('gpt-6.2-astra');
  });

  it('stops with no key, with a bad key, and on any other error, and never shows the key', async () => {
    expect((await creditCheck(undefined, answer(200, {}) as unknown as typeof fetch)).ok).toBe(false);
    const bad = await creditCheck('sk-secret-123', answer(401, { error: { code: 'invalid_api_key' } }) as unknown as typeof fetch);
    expect(bad.ok).toBe(false);
    expect(bad.message).not.toContain('sk-secret-123');
  });

  it('goes on when the tiny call answers', async () => {
    expect(await creditCheck('key', answer(200, { status: 'completed', output_text: 'OK' }) as unknown as typeof fetch)).toEqual({ ok: true, message: expect.any(String) });
  });
});

describe('the texts table', () => {
  const sample = {
    en: { 'b.go': 'Go', 'a.say': 'Say "hi", then\nwait', 'a.left_one': '{count} word left', 'a.left_other': '{count} words left' },
    languages: [
      { code: 'fa', plural: ['one', 'other'] },
      { code: 'ar', plural: ['zero', 'one', 'two', 'few', 'many', 'other'] },
    ],
    tables: { fa: { 'b.go': 'برو', 'a.say': 'بگو «سلام»، بعد\nصبر کن', 'a.left_one': '{count} کلمه مانده', 'a.left_other': '{count} کلمه مانده' }, ar: { 'b.go': 'اذهب' } },
    notes: { a: 'Screen A', 'a.say': 'A hint, with a comma', 'a.left': 'Count of words left', 'b.go': 'Button' },
    kaiEn: { hi: 'Hi! I’m Kai 👋' },
    kaiTables: { fa: { hi: 'سلام! 👋' } },
  };

  it('starts with a byte order mark, quotes commas, new lines and quotes, has a row per plural form, then Kai’s lines, with empty cells for what is missing', () => {
    const csv = appTextsCsv(sample);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv.slice(1).split('\r\n')).toEqual([
      'key,where,en,fa,ar',
      'a.left_zero,Count of words left,,,',
      'a.left_one,Count of words left,{count} word left,{count} کلمه مانده,',
      'a.left_two,Count of words left,,,',
      'a.left_few,Count of words left,,,',
      'a.left_many,Count of words left,,,',
      'a.left_other,Count of words left,{count} words left,{count} کلمه مانده,',
      'a.say,"A hint, with a comma","Say ""hi"", then\nwait","بگو «سلام»، بعد\nصبر کن",',
      'b.go,Button,Go,برو,اذهب',
      'kai.script.hi,,Hi! I’m Kai 👋,سلام! 👋,',
      '',
    ]);
  });
});
