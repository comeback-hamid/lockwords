import { expect, test } from 'vitest';

import { fixtureWordInfoMaker, infoOut, infoPrompt, isPhrase, makeInfo, readInfo, type WordInfoMaker } from '../../src/llm/word-info.js';
import { checkContent, contentPrompt, fixtureContentMaker } from '../../src/plan/card-content.js';
import type { Learner } from '../../src/plan/learner.js';

// The word info line (Hamid, 2026-12-14; docs/product.md 7.2): "noun · everyday · B1". The server keeps codes; the
// app has the words. At most 3 parts; a special fact takes the place of the register; a multi-word item is a phrase;
// no info = no line.
const learner: Learner = { learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', knownWords: 2800, cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, name: 'Maya', occupation: 'nurse', targetDate: null, targetNote: null, firstWords: null };

test('the usual three parts: part of speech, register, the word’s level', () => {
  const info = readInfo({ pos: 'Noun', register: 'everyday', level: 'b1', note: '' }, 'tip');
  expect(info).toEqual({ pos: 'noun', register: 'everyday', level: 'B1' });
  expect(infoOut(info)).toEqual({ pos: 'noun', register: 'everyday', level: 'B1' });
});

test('at most 3 parts: a special fact takes the place of the register, never a fourth part', () => {
  const info = readInfo({ pos: 'verb', register: 'everyday', level: 'A2', note: 'irregular' }, 'to go');
  expect(info).toEqual({ pos: 'verb', register: 'everyday', note: 'irregular', level: 'A2' }); // kept whole
  const out = infoOut(info)!;
  expect(out).toEqual({ pos: 'verb', note: 'irregular', level: 'A2' });
  expect(Object.keys(out)).toHaveLength(3);
  for (const note of ['uncountable', 'irregular plural', 'UK', 'us']) expect(Object.keys(infoOut(readInfo({ pos: 'noun', register: 'formal', level: 'B2', note }, 'advice'))!)).toEqual(['pos', 'note', 'level']);
  expect(infoOut(readInfo({ pos: 'noun', register: 'formal', level: 'B2', note: 'irregular plural' }, 'child'))!.note).toBe('irregular_plural');
});

test('"rude" stays: a learner must know it before they use the word', () => {
  expect(infoOut(readInfo({ pos: 'noun', register: 'rude', level: 'C1', note: 'uk' }, 'git'))).toEqual({ pos: 'noun', register: 'rude', level: 'C1' });
});

test('a multi-word item is a phrase; an article, "to" or a reflexive pronoun in front is not a second word', () => {
  expect(readInfo({ pos: 'verb', register: 'casual', level: 'B1' }, 'give up')!.pos).toBe('phrase');
  expect(readInfo({ pos: 'noun', register: 'everyday', level: 'A1' }, 'good morning')!.pos).toBe('phrase');
  expect(readInfo({ pos: 'noun', register: 'everyday', level: 'A2' }, 'la propina')!.pos).toBe('noun');
  expect(readInfo({ pos: 'verb', register: 'everyday', level: 'A1' }, 'to arrive')!.pos).toBe('verb');
  expect(readInfo({ pos: 'verb', register: 'everyday', level: 'A2' }, 'sich freuen')!.pos).toBe('verb');
  expect(readInfo({ pos: 'noun', register: 'everyday', level: 'A1' }, "l'eau")!.pos).toBe('noun');
  expect(isPhrase('早上好')).toBe(false); // no spaces to read: the model's own answer stays
  // A phrase the model gave no good part of speech for is still a phrase.
  expect(readInfo({ pos: 'saying', register: 'everyday' }, 'on the face of it')).toEqual({ pos: 'phrase', register: 'everyday' });
});

test('no info = no line: a part that is not one of our codes is left out, and with no part of speech there is nothing', () => {
  expect(readInfo({ pos: 'gerund', register: 'everyday', level: 'B1' }, 'running')).toBeNull();
  expect(readInfo(undefined, 'tip')).toBeNull();
  expect(readInfo(undefined, 'give up')).toBeNull();
  expect(readInfo({ pos: 'noun', register: 'poetic', level: 'Z9', note: 'archaic' }, 'tip')).toEqual({ pos: 'noun' });
  expect(readInfo({ pos: 5, register: {}, level: [], note: null }, 'tip')).toBeNull();
  expect(infoOut(null)).toBeUndefined();
  expect(infoOut(undefined)).toBeUndefined();
});

test('the card writer asks for the info and every card keeps it', async () => {
  const words = [{ text: 'tip' }, { text: 'follow up' }];
  const p = contentPrompt(learner, { title: 'At a restaurant', situation: null }, words);
  for (const part of ['- pos:', '- register:', '- level:', '- note:', 'irregular_plural']) expect(p).toContain(part);
  const made = checkContent(words, await fixtureContentMaker.content(learner, { title: 'T', situation: null }, words), false);
  expect(made[0]!.info).toEqual({ pos: 'noun', register: 'everyday', level: 'B1' });
  expect(made[1]!.info!.pos).toBe('phrase');
  // A writer that sends no info (or a wrong one) still makes the card: it just has no line.
  const bare = checkContent(words, words.map((w) => ({ word: w.text, translation: 'x', example: `I ${w.text}.`, pos: 'thing' })), false);
  expect(bare[0]).not.toHaveProperty('info');
});

test('filling older words: one call per language and 40 words; a failed call fills nothing and never throws', async () => {
  const calls: [string, number][] = [];
  const maker: WordInfoMaker = {
    info: async (language, words) => {
      calls.push([language, words.length]);
      if (language === 'de') throw new Error('busy');
      return fixtureWordInfoMaker.info(language, words);
    },
  };
  const todo = [...Array.from({ length: 45 }, (_, i) => ({ id: `e${i}`, word: `word${i}`, example: 'An example.', language: 'en' })), { id: 'g', word: 'Haus', example: 'Das Haus.', language: 'de' }];
  const made = await makeInfo(maker, todo);
  expect(calls).toEqual([['en', 40], ['en', 5], ['de', 1]]);
  expect(made).toHaveLength(45);
  expect(made[0]).toEqual({ id: 'e0', info: { pos: 'noun', register: 'everyday', level: 'B1' } });
  expect(infoPrompt('en', [{ word: 'tip', example: 'Leave a tip.' }])).toContain('1. tip | Leave a tip.');
});
