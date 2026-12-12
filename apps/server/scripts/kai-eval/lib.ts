/* eslint-disable @typescript-eslint/no-explicit-any -- the eval reads loose JSON from the models and from out/ */
// Shared parts of the Kai chat eval (npm run kai:eval): real Kai calls with the server's own prompts and checks, a model
// that plays the learner, a judge model, and cost counting. The tab rules (src/kai/tab.ts) run here in memory, without a
// database: keep them in step when the tab changes (the tests in test/integration/kai-tab.test.ts are the truth).
import { claudeKaiChat, claudeScriptTranslator, claudeUseItJudge } from '../../src/llm/claude.js';
import { GAP, claudeOpenerWriter, OpenerSchema } from '../../src/llm/kai-opener.js';
import { KaiAnswerSchema } from '../../src/llm/kai-chat.js';
import { wordInHistory } from '../../src/kai/abilities/words.js';
import { NO_DECK_FACTS } from '../../src/kai/abilities/decks.js';
import { toChoices } from '../../src/kai/abilities/plan.js';
import { ENGLISH_SCRIPT } from '../../src/kai/script.js';
import { asksForExample } from '../../src/llm/examples.js';
import { UseItSchema } from '../../src/llm/use-it.js';
import { isSentenceTry } from '../../src/kai/sentence-try.js';
import { westernDigits } from '../../src/kai/tab.js';
import type { Learner, W } from './learners.js';

export const KEY = process.env.ANTHROPIC_API_KEY!;
const OPENAI = process.env.OPENAI_API_KEY!;

// ---- cost: count tokens of every Anthropic call by model
export const usage: Record<string, { in: number; out: number; calls: number }> = {};
const countingFetch: typeof fetch = async (url, init) => {
  const res = await fetch(url, init);
  try {
    const body = JSON.parse(String(init?.body ?? '{}'));
    const j = await res.clone().json();
    const m = body.model ?? '?';
    usage[m] ??= { in: 0, out: 0, calls: 0 };
    usage[m].in += j.usage?.input_tokens ?? 0;
    usage[m].out += j.usage?.output_tokens ?? 0;
    usage[m].calls++;
  } catch {
    // no usage in this answer
  }
  return res;
};
export const kaiChat = claudeKaiChat(KEY, countingFetch);
export const opener = claudeOpenerWriter(KEY, countingFetch);
export const useIt = claudeUseItJudge(KEY, countingFetch);
const translator = claudeScriptTranslator(KEY, countingFetch);
export { OpenerSchema, wordInHistory, ENGLISH_SCRIPT };

// ---- the Kai script lines the tab uses, in a language (the server translates and keeps them)
const KEYS = ['tabMore', 'tabQuiz', 'tabUseIt', 'tabAddWord', 'tabQuizAsk', 'tabQuizRight', 'tabQuizWrong', 'tabQuizAgain', 'tabPracticeNow', 'tabGoPractice', 'openerNewWord', 'openerNewWordYes', 'openerNewWordJob', 'openerNewWordNo', 'openerPraise', 'openerPraiseTry', 'replyExample', 'replySkip'];
const scripts: Record<string, Promise<Record<string, string>>> = {};
const english: Record<string, string> = Object.fromEntries(KEYS.map((k) => [k, ENGLISH_SCRIPT[k] ?? k]));
export function script(language: string): Promise<Record<string, string>> {
  if (language === 'English') return Promise.resolve(english);
  scripts[language] ??= translator.translate(language, english).catch(() => english);
  return scripts[language]!;
}
const fill = (line: string, v: Record<string, string | number>) => line.replace(/\{(\w+)\}/g, (a, k) => (k in v ? String(v[k]) : a));
const plain = (t: string) => t.replaceAll('**', '').trim();
export async function sline(l: Learner, key: string, v: Record<string, string | number> = {}) {
  const [a, b] = await Promise.all([script(l.learning), script(l.native)]);
  return { text: fill(a[key] ?? english[key] ?? key, v), translation: plain(fill(b[key] ?? english[key] ?? key, v)) };
}
export type Choice = { text: string; translation: string | null };
export async function schoice(l: Learner, key: string): Promise<Choice> {
  const s = await sline(l, key);
  return { text: plain(s.text), translation: s.translation };
}
const asks = (line: string) => /[?？؟]$/.test(line.replace(/[\s*\p{Extended_Pictographic}\u{FE0F}\u{200D}]+$/u, ''));
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
// src/kai/tab.ts `ending`: a question, or 2+ options; else fixed buttons fill up by mode.
export type Mode = 'talk' | 'sentence' | 'moves' | 'word';
export async function ending(l: Learner, choices: Choice[], last: string, mode: Mode = 'talk'): Promise<{ choices: Choice[]; filled: boolean }> {
  if (mode === 'moves' || asks(last) || choices.length >= 2) return { choices, filled: false };
  const out = [...choices];
  const keys = mode === 'sentence' ? ['replyExample', 'replySkip'] : mode === 'word' ? ['tabUseIt', 'tabQuiz'] : ['tabMore', 'tabQuiz'];
  for (const k of keys) { const c = await schoice(l, k); if (out.length < 2 && !out.some((o) => same(o.text, c.text))) out.push(c); }
  return { choices: out, filled: true };
}
const turnBy = <T>(list: T[], key: string) => { const n = [...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length; return [...list.slice(n), ...list.slice(0, n)]; };
function quizOf(words: W[], pool: W[], key: string): { word: W; choices: Choice[] } | null {
  for (const w of pool) {
    const wrong = [...new Set(words.filter((o) => o !== w && !same(o.translation, w.translation)).map((o) => o.translation))].slice(0, 2);
    if (wrong.length === 2) return { word: w, choices: turnBy([w.translation, ...wrong], key + w.word).map((text) => ({ text, translation: null })) };
  }
  return null;
}

// ---- a chat in memory, the way src/kai/chat.ts and src/kai/tab.ts run a tab turn
export type Msg = { from: 'kai' | 'user'; text: string; translation?: string; word?: any; choices?: Choice[]; sentenceCardId?: string; quizWord?: string; kind?: string; filled?: boolean; judged?: { good: boolean }; day?: number; how?: string };
// day: which day of the chat (0 = the first); a sentence ask ends with its day.
export type Chat = { l: Learner; msgs: Msg[]; notes: string[]; day: number; opener?: { kind: string; word?: string; answer?: string; answered: boolean } };

const findWord = (l: Learner, word: string) => l.words.find((x) => same(x.word, word) || same(plain(x.word), plain(word)));
const DAY0 = Date.parse('2026-12-07T12:00:00Z');
const dayName = (d: number) => new Date(DAY0 + d * 86_400_000).toISOString().slice(0, 10);

async function push(c: Chat, user: string, lines: { text: string; translation: string }[], last: Partial<Msg>): Promise<Msg[]> {
  c.msgs.push({ from: 'user', text: user, day: c.day });
  const out: Msg[] = lines.map((x, i) => ({ from: 'kai' as const, ...x, day: c.day, ...(i === lines.length - 1 ? last : {}) }));
  c.msgs.push(...out);
  return out;
}

export async function kaiTurn(c: Chat, text: string, opts: { asked?: 'add_word' | 'make_deck'; plan?: boolean } = {}): Promise<Msg[]> {
  const { l } = c;
  const last = [...c.msgs].reverse().find((m) => m.from === 'kai');
  const tapped = !!last?.choices?.some((o) => same(o.text, text));
  const answering = c.opener && !c.opener.answered && !opts.asked ? c.opener : null;
  const says = async (...keys: string[]) => (await Promise.all(keys.map((k) => schoice(l, k)))).some((ch, i) => same(text, ch.text) || same(text, ENGLISH_SCRIPT[keys[i]!]!));
  // "Quiz me" / "Another quiz": the server's quiz; a tap on its meanings; "Practice in Review".
  if (!opts.asked && last?.quizWord && tapped) {
    const w = findWord(l, last.quizWord)!;
    if (answering) answering.answered = true;
    return push(c, text, [await sline(l, same(text, w.translation) ? 'tabQuizRight' : 'tabQuizWrong', { word: w.word, meaning: w.translation })], { choices: [await schoice(l, 'tabQuizAgain'), await schoice(l, 'tabPracticeNow')], kind: 'server-quiz-answer' });
  }
  if (!opts.asked && (await says('tabQuiz', 'tabQuizAgain'))) {
    const due = [...l.words.filter((w) => w.due), ...l.words.filter((w) => !w.due)];
    const q = quizOf(l.words, turnBy(due.slice(0, 8), String(c.msgs.length)), String(c.msgs.length));
    if (q) {
      if (answering) answering.answered = true;
      return push(c, text, [await sline(l, 'tabQuizAsk', { word: q.word.word })], { choices: q.choices, quizWord: q.word.word, kind: 'server-quiz' });
    }
  }
  if (!opts.asked && (await says('tabPracticeNow'))) return push(c, text, [await sline(l, 'tabGoPractice')], { choices: [], kind: 'action:review' });
  // A sentence Kai asked for today: a real try is judged (src/kai/tab.ts judge, src/kai/sentence-try.ts).
  const askToday = last?.sentenceCardId && last.day === c.day ? last.sentenceCardId : null;
  if (askToday && !tapped && !opts.asked) {
    const card = findWord(l, askToday);
    const notATry = card ? asksForExample(text, card.word) || !isSentenceTry(text, card.word) : false;
    if (card && !notATry) {
      if (answering) answering.answered = true;
      const v = UseItSchema.parse(await useIt.check({ word: card.word, translation: card.translation, sentence: text, learningLanguage: l.learning, nativeLanguage: l.native, chat: 'target' }));
      const tr = v.translations && v.translations.length === v.lines.length ? v.translations : null;
      const lines = v.lines.map((t: string, i: number) => ({ text: t, translation: plain(tr?.[i] || t) }));
      const follow: Choice[] = v.good && v.followUp ? [{ text: v.followUp, translation: null }] : [];
      const ch = v.good ? await ending(l, follow, lines.at(-1)!.text) : { choices: [await schoice(l, 'replyExample'), await schoice(l, 'replySkip')], filled: false };
      return push(c, text, lines, { choices: ch.choices, filled: ch.filled, judged: { good: v.good }, ...(v.good ? {} : { sentenceCardId: card.word }) });
    }
  }
  const keepAsking = askToday && !tapped && !opts.asked ? askToday : null;
  const history = c.msgs.slice(-20).map((m) => ({ from: m.from, text: wordInHistory(m.text, m.word), day: dayName(m.day ?? 0) }));
  const due = l.words.filter((x) => x.due).length;
  const ctx = {
    name: l.name, learningLanguage: l.learning, nativeLanguage: l.native, cefr: l.cefr, knownWords: l.knownWords,
    goal: l.goal, goalOther: l.goalOther, interests: l.interests, notes: c.notes, history,
    words: { total: l.learned + 15, reviewedLastDay: 10, dueNow: due, sample: l.words.slice(0, 10).map((x) => ({ word: x.word, translation: x.translation })) },
    opening: false, firstVisit: false, userText: text, today: dayName(c.day), decks: NO_DECK_FACTS,
    plan: opts.plan ? { goalWords: 1000, decks: 12, canChange: 9, titles: ['Everyday basics', 'At work', 'Food and cooking', 'Travel and transport'], working: false } : null,
    tab: { ...(answering ? { opener: { kind: answering.kind, tapped, ...(answering.word ? { word: answering.word } : {}), ...(answering.answer ? { answer: answering.answer } : {}) } } : {}), ...(opts.asked ? { asked: opts.asked } : {}) },
  };
  if (opts.asked) c.msgs.push({ from: 'kai', text: opts.asked === 'add_word' ? 'Which word do you want to add?' : 'What should your deck be about?', day: c.day });
  let answer: any = null;
  for (let i = 0; i < 2 && !answer; i++) {
    try {
      const p = KaiAnswerSchema.safeParse(await kaiChat.answer(ctx as never));
      if (p.success) answer = p.data;
      else console.error('kai answer rejected', JSON.stringify(p.error.issues).slice(0, 400));
    } catch (e) {
      console.error('kai call failed', (e as Error).message);
    }
  }
  if (answer === null) return push(c, text, [{ text: '[kai_unavailable]', translation: '' }], {});
  if (answering) answering.answered = true;
  const owned = answer.word ? findWord(l, answer.word.word) : null;
  let lines = answer.lines as { text: string; translation: string }[];
  if (answer.word && !owned && !answer.planChange) lines = [...lines.slice(0, -1), await sline(l, 'tabAddWord', { word: answer.word.word })];
  const choices: Choice[] = toChoices(answer.options, answer.optionTranslations).map((x: any) => ({ text: x.text, translation: x.translation }));
  const asksFor = answer.sentence ? findWord(l, answer.sentence) : null;
  const mode: Mode = answer.planChange || answer.action === 'review' ? 'moves' : asksFor || keepAsking ? 'sentence' : answer.word ? 'word' : 'talk';
  const ended = await ending(l, choices, lines.at(-1)!.text, mode);
  for (const n of answer.remember ?? []) if (!c.notes.includes(n)) c.notes.push(n);
  const sentence = asksFor?.word ?? keepAsking ?? undefined;
  return push(c, text, lines, {
    choices: ended.choices, filled: ended.filled, ...(answer.word ? { word: answer.word } : {}), ...(sentence ? { sentenceCardId: sentence } : {}),
    ...(answer.sentence && !asksFor ? { kind: `sentence-not-a-word:${answer.sentence}` } : {}), ...(answer.planChange ? { kind: `planChange:${answer.planChange}` } : {}),
    ...(answer.decks?.length ? { kind: `decks:${answer.decks.map((d: any) => d.title).join(' | ')}` } : {}), ...(answer.action ? { kind: `action:${answer.action}` } : {}),
  });
}

// ---- the opener, the way src/kai/tab.ts `make` builds it
export const KINDS = ['fun_fact', 'quiz', 'praise', 'about_day', 'which_right', 'culture', 'sentence', 'fill_gap', 'yesterday', 'new_word', 'streak'];
export type Opener = { lines: { text: string; translation: string }[]; choices: Choice[]; word?: W; answer?: string; fallback?: string; error?: string; card?: boolean };
async function fallbackQuiz(l: Learner, why: string): Promise<Opener> {
  const q = quizOf(l.words, l.words, 'fallback')!;
  return { lines: [await sline(l, 'tabQuizAsk', { word: q.word.word })], choices: q.choices, word: q.word, answer: q.word.translation, error: `${why} → server quiz` };
}
export async function makeOpener(l: Learner, kind: string, run: number, lastTalk: { from: 'kai' | 'user'; text: string }[] = []): Promise<Opener> {
  const about = { goal: l.goalOther || l.goal, job: l.job, interests: l.interests, ...(lastTalk.length ? { lastTalk } : {}) };
  const input = { learningLanguage: l.learning, nativeLanguage: l.native, cefr: l.cefr, name: run % 2 === 0 ? l.name : null, about };
  if (kind === 'new_word') return { lines: [await sline(l, 'openerNewWord')], choices: [await schoice(l, 'openerNewWordYes'), await schoice(l, 'openerNewWordJob'), await schoice(l, 'openerNewWordNo')] };
  const pool = run % 2 === 0 ? l.words : [...l.words.slice(1), l.words[0]!];
  const due = pool.find((x) => x.due) ?? pool[0]!;
  let word: W | undefined; let answer: string | undefined; let fixed: Choice[] = []; let praise: any;
  if (['fun_fact', 'culture', 'about_day'].includes(kind)) word = pool[0];
  if (kind === 'sentence' || kind === 'which_right') word = due;
  if (kind === 'quiz') { const q = quizOf(l.words, pool, String(run))!; word = q.word; answer = q.word.translation; fixed = q.choices; }
  if (kind === 'fill_gap') { word = due; answer = due.word; fixed = turnBy([due.word, ...l.words.filter((o) => o !== due).slice(0, 2).map((o) => o.word)], String(run)).map((text) => ({ text, translation: null })); }
  if (kind === 'praise') praise = { learned: l.learned, weeks: l.weeks, words: [l.words[0]!.word, l.words[1]!.word] };
  if (kind === 'yesterday' && !lastTalk.some((m) => m.from === 'user')) return { lines: [], choices: [], error: 'yesterday: no last talk (skipped)' };
  const full = { ...input, kind, ...(word ? { word: { word: word.word, translation: word.translation, example: word.example } } : {}), ...(praise ? { praise } : {}), ...(kind === 'streak' ? { streak: 30 } : {}) };
  let raw: unknown;
  try {
    raw = await opener.write(full as never);
  } catch (e) {
    return fallbackQuiz(l, `model failed: ${(e as Error).message}`);
  }
  const p = OpenerSchema.safeParse(raw);
  if (!p.success) return fallbackQuiz(l, `wrong shape: ${p.error.message.slice(0, 200)}`);
  let lines = p.data.lines; let choices: Choice[] = p.data.choices.map((x: any) => ({ text: x.text, translation: x.translation || null }));
  let fallback: string | undefined;
  const nums = () => lines.flatMap((x: any) => westernDigits(x.text).match(/\d+/g) ?? []);
  if (praise) {
    const allowed = new Set([String(praise.learned), String(praise.weeks)]);
    if (!nums().includes(String(praise.learned)) || nums().some((n: string) => !allowed.has(n))) {
      fallback = `praise numbers rejected (${nums().join(',') || 'none'}) → fixed line`;
      lines = [await sline(l, 'openerPraise', { count: praise.learned, first: praise.words[0], second: praise.words[1] })];
      choices = [await schoice(l, 'openerPraiseTry'), await schoice(l, 'tabQuiz')];
    }
  }
  if (kind === 'streak' && (!nums().includes('30') || nums().some((n) => n !== '30'))) return fallbackQuiz(l, `streak numbers ${nums().join(',')}`);
  if (kind === 'which_right') {
    const r = p.data.right?.replaceAll('**', '').trim(); const w = p.data.wrong?.replaceAll('**', '').trim();
    if (!r || !w || same(r, w) || r.length > 40 || w.length > 40) return fallbackQuiz(l, 'which_right: no two short sentences');
    answer = r; fixed = turnBy([r, w], String(run)).map((text) => ({ text, translation: null }));
  }
  if (kind === 'fill_gap' && (!lines.some((x) => x.text.includes(GAP)) || lines.some((x) => plain(x.text).toLowerCase().includes(word!.word.toLowerCase())))) return fallbackQuiz(l, 'fill_gap: no gap or word given away');
  if (fixed.length) choices = fixed;
  else if (choices.length < 2) choices = (await ending(l, choices, '', kind === 'sentence' ? 'sentence' : 'talk')).choices;
  return { lines, choices: choices.slice(0, 3), ...(word ? { word } : {}), ...(answer ? { answer } : {}), ...(fallback ? { fallback } : {}), card: ['fun_fact', 'sentence', 'culture', 'about_day'].includes(kind) };
}

// ---- other models
export async function openai(model: string, system: string, user: string, json = false): Promise<string> {
  for (let i = 0; i < 3; i++) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { authorization: `Bearer ${OPENAI}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], ...(json ? { response_format: { type: 'json_object' } } : {}), reasoning_effort: 'low' }),
    });
    if (res.ok) {
      const j: any = await res.json();
      usage[model] ??= { in: 0, out: 0, calls: 0 };
      usage[model].in += j.usage?.prompt_tokens ?? 0; usage[model].out += j.usage?.completion_tokens ?? 0; usage[model].calls++;
      return j.choices[0].message.content as string;
    }
    await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
  }
  throw new Error('openai failed');
}

export const MOODS = ['answer Kai normally, at your level', 'answer with a mistake typical for your level', 'answer in your own native language', 'say you do not know / do not understand', 'go a bit off-topic (something from your life)', 'be bored: very short or lukewarm answer', 'ask Kai a question about the language', 'answer normally and ask something back'];

export async function learnerSays(c: Chat, mood: string): Promise<string> {
  const { l } = c;
  const view = c.msgs.slice(-12).map((m) => `${m.from === 'kai' ? 'Kai' : 'You'}: ${m.text}${m.from === 'kai' && m.translation && m.translation !== m.text ? `  (translation shown under it: ${m.translation})` : ''}${m.word ? ` [word card: ${m.word.word} = ${m.word.translation}]` : ''}${m.choices?.length ? `\n   [buttons: ${m.choices.map((x) => x.text).join(' | ')}]` : ''}`).join('\n');
  const sys = `You play a real language learner chatting with Kai, the tutor in a flashcard app, on a phone. ${l.persona} You are learning ${l.learning} (CEFR ${l.cefr}); your native language is ${l.native}. Write like a real person on a phone: short (usually 1 line, often a few words), natural, no emoji unless it fits, never perfect beyond your level. Never mention that you are an AI or playing a role. Output only your message.`;
  const user = `The chat so far:\n${view}\n\nThis time: ${mood}. Write your next message.`;
  return (await openai('gpt-5-mini', sys, user)).trim().replace(/^You:\s*/, '');
}
