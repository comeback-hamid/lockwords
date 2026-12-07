import type { CardsStore, ProfilesStore } from '../app.js';
import { asksForExample } from '../llm/examples.js';
import { OpenerSchema, type OpenerInput, type OpenerWriter } from '../llm/kai-opener.js';
import { UseItSchema, type UseItJudge } from '../llm/use-it.js';
import { listedLanguage } from '../onboarding/languages.js';
import { reviewDay } from '../review/day.js';
import { applySwipe, canSwipe } from '../review/srs.js';
import type { Choice } from './abilities/plan.js';
import { kaiTurn, MAX_TURNS_PER_DAY, type EndingMode, type KaiMessage, type KaiStore, type TurnResult } from './chat.js';
import type { KaiNotices } from './notice.js';
import type { ScriptReader } from './script.js';
import { isSentenceTry } from './sentence-try.js';
import type { EventName, KaiTabStore, OpenerKind, OpenerRow, OpenerToSave, TabWord } from './tab-store.js';

// Round 5: the Kai tab (docs/v2/round-5.md A, docs/v2/contract.md 13). The daily opener, the dot, turns that always end
// with something to answer, a sentence Kai asked for that counts as a review, and the counting (A6).

export const OPENER_KINDS: readonly OpenerKind[] = ['fun_fact', 'quiz', 'praise', 'sentence', 'new_word'];
export const PRAISE_MIN_WORDS = 5;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type OpenerOut = { opener: { id: string; kind: OpenerKind; day: string; answered: boolean; word?: string; cardId?: string } | null; messages: KaiMessage[]; removed: string[] };
export type DotOut = { dot: boolean; opener: 'new' | 'waiting' | null; notice: boolean };
type ChatDeps = Parameters<typeof kaiTurn>[0];
export type KaiTab = ReturnType<typeof createKaiTab>;

export type KaiTabDeps = {
  store: KaiTabStore;
  writer: OpenerWriter;
  script: ScriptReader;
  cards: Pick<CardsStore, 'get' | 'today' | 'saveSwipe' | 'languages'>;
  useItJudge: UseItJudge;
};

const plain = (t: string) => t.replaceAll('**', '').trim();
const fill = (line: string, values: Record<string, string | number>) => line.replace(/\{(\w+)\}/g, (all, k: string) => (k in values ? String(values[k]) : all));
// The end of a line without its emoji and marks: does it ask something?
const asks = (line: string) => /[?？؟]$/.test(line.replace(/[\s*\p{Extended_Pictographic}\u{FE0F}\u{200D}]+$/u, ''));
// Persian (۰–۹) and Arabic (٠–٩) digits read as 0 to 9: a Persian praise line wrote ۴۲۰ and always fell back.
export const westernDigits = (t: string) => t.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
// A steady order from a text, so a quiz's buttons do not move when it is read again.
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function createKaiTab(deps: KaiTabDeps) {
  const { store } = deps;
  const scripts = async (learning: string, native: string) => {
    const [l, n] = await Promise.all([deps.script(learning), deps.script(native)]);
    const line = (key: string, values: Record<string, string | number> = {}) => ({ text: fill(l[key] ?? '', values), translation: plain(fill(n[key] ?? '', values)) });
    const choice = (key: string): Choice => ({ text: plain(l[key] ?? ''), translation: plain(n[key] ?? ''), action: null });
    return { line, choice };
  };
  type Scripts = Awaited<ReturnType<typeof scripts>>;
  // Every Kai tab answer ends with a question, or 2 or more options: fixed ones fill up. After a sentence ask they are
  // "Show me an example" and "Skip this word"; else "Tell me more" and "Quiz me". `moves`: the app leaves the chat (Review)
  // or a plan change starts, so nothing is added.
  const ending = (s: Scripts) => (choices: Choice[], last: string, mode: EndingMode = 'talk') => {
    if (mode === 'moves' || asks(last) || choices.length >= 2) return choices;
    const out = [...choices];
    const fill = mode === 'sentence' ? [s.choice('replyExample'), s.choice('replySkip')] : mode === 'word' ? [s.choice('tabUseIt'), s.choice('tabQuiz')] : [s.choice('tabMore'), s.choice('tabQuiz')];
    for (const c of fill) if (out.length < 2 && !out.some((o) => same(o.text, c.text))) out.push(c);
    return out;
  };
  const count = (userId: string, name: EventName, details: Record<string, string | number | boolean>, now: Date) => store.event(userId, name, details, now).catch(() => {});

  // The opener of one kind, or null when it cannot be made for this learner (then the next kind is tried).
  async function make(kind: OpenerKind, c: { userId: string; s: Scripts; input: Omit<OpenerInput, 'kind'>; words: TabWord[]; last: OpenerRow | null; day: string; now: Date }): Promise<OpenerToSave | null> {
    const base = { day: c.day, kind, answer: null as string | null, card: false, sentence: false };
    if (kind === 'new_word') return { ...base, word: null, lines: [c.s.line('openerNewWord')], choices: [c.s.choice('openerNewWordYes'), c.s.choice('openerNewWordNo')] };
    // A word not used by the last opener, when there is another.
    const fresh = c.words.filter((w) => !c.last?.cardId || w.cardId !== c.last.cardId);
    const pool = fresh.length ? fresh : c.words;
    let word: TabWord | undefined;
    let answer: string | null = null;
    let quiz: Choice[] = [];
    let praise: OpenerInput['praise'];
    if (kind === 'fun_fact') word = pool[0];
    if (kind === 'sentence') word = pool.find((w) => w.due) ?? pool[0]; // due today when possible, Hard first (the order of `words`)
    if (kind === 'quiz') {
      for (const w of pool) {
        const wrong = [...new Set(c.words.filter((o) => o.cardId !== w.cardId && !same(o.translation, w.translation)).map((o) => o.translation))].slice(0, 2);
        if (wrong.length < 2) continue;
        word = w;
        answer = w.translation;
        const all = [w.translation, ...wrong];
        const turn = hash(`${c.day}${w.cardId}`) % 3;
        quiz = [...all.slice(turn), ...all.slice(0, turn)].map((text) => ({ text, translation: null, action: null }));
        break;
      }
    }
    if (kind === 'praise') {
      const p = await store.progress(c.userId);
      if (p.learned < PRAISE_MIN_WORDS || c.words.length < 2) return null;
      const weeks = Math.max(1, Math.ceil((c.now.getTime() - (p.since ?? c.now).getTime()) / WEEK_MS));
      praise = { learned: p.learned, weeks, words: [c.words[0]!.word, c.words[1]!.word] };
    }
    if (kind !== 'praise' && !word) return null;
    const input: OpenerInput = { ...c.input, kind, ...(word ? { word: { word: word.word, translation: word.translation, example: word.example } } : {}), ...(praise ? { praise } : {}) };
    const written = OpenerSchema.parse(await deps.writer.write(input)); // a failed call or a wrong shape: the caller falls back
    let lines = written.lines;
    let choices: Choice[] = written.choices.map((x) => ({ text: x.text, translation: x.translation || null, action: null }));
    if (praise) {
      // The model's numbers must be the server's: any other number, or no count at all, and the fixed line is used.
      const allowed = new Set([String(praise.learned), String(praise.weeks)]);
      const numbers = lines.flatMap((l) => westernDigits(l.text).match(/\d+/g) ?? []);
      if (!numbers.includes(String(praise.learned)) || numbers.some((n) => !allowed.has(n))) {
        lines = [c.s.line('openerPraise', { count: praise.learned, first: praise.words[0], second: praise.words[1] })];
        choices = [c.s.choice('openerPraiseTry'), c.s.choice('tabQuiz')];
      }
    }
    if (kind === 'quiz') choices = quiz;
    else if (choices.length < 2) choices = ending(c.s)(choices, '', kind === 'sentence' ? 'sentence' : 'talk');
    return { ...base, word: word ?? null, answer, lines, choices: choices.slice(0, 3), card: kind === 'fun_fact' || kind === 'sentence', sentence: kind === 'sentence' };
  }

  return {
    // POST /v1/kai/opener: today's opener, made once (the first time the tab is opened that day).
    async open(profiles: ProfilesStore, kai: KaiStore, userId: string, now: Date, zone?: string): Promise<OpenerOut> {
      const profile = await profiles.get(userId);
      if (!profile) return { opener: null, messages: [], removed: [] };
      const { day, end } = reviewDay(now, zone);
      let row = await store.opener(userId, day);
      let removed: string[] = [];
      if (!row) {
        const [s, words, last, name] = await Promise.all([scripts(profile.learningLanguage, profile.nativeLanguage), store.words(userId, end, day), store.lastBefore(userId, day), store.name(userId)]);
        const c = {
          userId, s, words, last, day, now,
          input: { learningLanguage: listedLanguage(profile.learningLanguage)?.name ?? profile.learningLanguage, nativeLanguage: listedLanguage(profile.nativeLanguage)?.name ?? profile.nativeLanguage, cefr: profile.cefr, name },
        };
        // The kinds take turns after the last one; a kind that cannot be made is skipped. The model failing gives new_word.
        const from = last ? OPENER_KINDS.indexOf(last.kind) + 1 : 0;
        let made: OpenerToSave | null = null;
        for (let i = 0; i < OPENER_KINDS.length && !made; i++) {
          const kind = OPENER_KINDS[(from + i) % OPENER_KINDS.length]!;
          try {
            made = await make(kind, c);
          } catch {
            made = await make('new_word', c); // the model failed or wrote a wrong shape: the fixed lines
          }
        }
        const saved = await store.save(userId, made!, now);
        row = saved.opener;
        removed = saved.removed;
        if (saved.made) await count(userId, 'opener_shown', { kind: row.kind }, now);
      }
      const messages = (await kai.byIds?.(userId, row.messageIds)) ?? [];
      return { opener: { id: row.id, kind: row.kind, day: row.day, answered: row.answered, ...(row.word ? { word: row.word } : {}), ...(row.cardId ? { cardId: row.cardId } : {}) }, messages, removed };
    },

    // GET /v1/kai/dot: the tab's dot. 'new' = today's opener is not made yet; 'waiting' = it is not answered.
    async dot(profiles: ProfilesStore, notices: Pick<KaiNotices, 'current'> | undefined, userId: string, now: Date, zone?: string): Promise<DotOut> {
      if (!(await profiles.get(userId))) return { dot: false, opener: null, notice: false };
      const row = await store.opener(userId, reviewDay(now, zone).day);
      const opener = !row ? 'new' : row.answered ? null : 'waiting';
      const notice = notices ? (await notices.current(userId).catch(() => null)) !== null : false;
      return { dot: opener !== null || notice, opener, notice };
    },

    event: (userId: string, name: EventName, details: Record<string, string | number | boolean>, now: Date) => count(userId, name, details, now),
    // A word card added from the chat: counted, and whether it came from an opener.
    async wordAdded(userId: string, messageId: string, now: Date) {
      await count(userId, 'word_added', { fromOpener: (await store.openerOfMessage(userId, messageId).catch(() => null)) !== null }, now);
    },
    // "Generate" on a deck Kai offered in the chat.
    async deckMade(userId: string, deckId: string, now: Date) {
      if (await store.offeredDeck(userId, deckId).catch(() => false)) await count(userId, 'deck_made', {}, now);
    },

    // POST /v1/kai/chat/turns with `tab: true`: one typed or tapped text.
    async turn(chat: ChatDeps, userId: string, text: string, now: Date, opts: { asked?: 'add_word' | 'make_deck'; zone?: string } = {}): Promise<TurnResult> {
      const profile = await chat.profiles.get(userId);
      if (!profile) return { ok: false, error: 'no_profile' };
      const [s, newest] = await Promise.all([scripts(profile.learningLanguage, profile.nativeLanguage), store.newest(userId)]);
      const kaiLine = newest?.from === 'kai' ? newest : null;
      const tapped = kaiLine ? kaiLine.options.some((o) => same(o, text)) : false;
      const opener = kaiLine?.openerId ? await store.openerById(userId, kaiLine.openerId) : null;
      const answering = opener && !opener.answered && !opts.asked ? opener : null;
      // A sentence ask ends with the day: the next day's "hi" is a new talk, not an answer to it.
      const askToday = kaiLine?.sentenceCardId && reviewDay(kaiLine.createdAt, opts.zone).day === reviewDay(now, opts.zone).day ? kaiLine.sentenceCardId : null;

      let result: TurnResult;
      if (askToday && !tapped && !opts.asked) result = await judge(chat, s, userId, askToday, text, now, opts.zone);
      else {
        const asked = opts.asked ? s.line(opts.asked === 'add_word' ? 'tabAskWord' : 'tabAskDeck') : undefined;
        result = await kaiTurn(chat, userId, text, now, {
          tab: {
            context: { ...(answering ? { opener: { kind: answering.kind, tapped, ...(answering.word ? { word: answering.word } : {}), ...(answering.answer ? { answer: answering.answer } : {}) } } : {}), ...(opts.asked ? { asked: opts.asked } : {}) },
            ...(asked ? { asked } : {}),
            ending: ending(s),
            owned: (word) => store.owned(userId, word),
            addLine: (word) => s.line('tabAddWord', { word }),
            cardOf: (word) => store.cardOf(userId, word),
          },
        });
      }
      if (result.ok && answering && (await store.answered(userId, answering.id, now).catch(() => false))) await count(userId, 'opener_answered', { kind: answering.kind, how: tapped ? 'tapped' : 'typed' }, now);
      return result;
    },
  };

  // The learner's sentence with the word Kai asked for. A good one counts like a Got it: once a day, only for a word
  // of today's round (the same rule as Use it in Review). A bad one keeps asking.
  async function judge(chat: ChatDeps, s: Scripts, userId: string, cardId: string, text: string, now: Date, zone?: string): Promise<TurnResult> {
    if ((await chat.kai.userTurnsSince(userId, new Date(now.getTime() - DAY_MS))) >= MAX_TURNS_PER_DAY) return { ok: false, error: 'too_many_messages' };
    const card = await deps.cards.get(userId, cardId);
    // No such card any more: a normal turn. A typed ask for an example ("another example") is not a try, nor is a
    // greeting, a thanks or a "later" (isSentenceTry): Kai answers it and keeps asking for the sentence.
    const notATry = card ? asksForExample(text, card.word) || !isSentenceTry(text, card.word) : false;
    if (!card || notATry) return kaiTurn(chat, userId, text, now, { tab: { context: {}, ending: ending(s), owned: (w) => store.owned(userId, w), addLine: (w) => s.line('tabAddWord', { word: w }), cardOf: (w) => store.cardOf(userId, w), ...(notATry ? { keepAsking: cardId } : {}) } });
    let verdict;
    try {
      const { learningLanguage, nativeLanguage } = await deps.cards.languages(userId);
      verdict = UseItSchema.parse(await deps.useItJudge.check({ word: card.word, translation: card.translation, sentence: text, learningLanguage, nativeLanguage, chat: 'target' }));
    } catch {
      return { ok: false, error: 'kai_unavailable' };
    }
    const translations = verdict.translations && verdict.translations.length === verdict.lines.length ? verdict.translations : null;
    const lines = verdict.lines.map((l, i) => ({ text: l, translation: plain(translations?.[i] || l) }));
    let counted = false;
    let stage = card.stage;
    if (verdict.good && deps.cards.today && deps.cards.saveSwipe) {
      const { day, end } = reviewDay(now, zone);
      const next = applySwipe(card, 'got_it', now);
      const after = { stage: next.stage, known: next.known, hard: next.hard, dueAt: next.dueAt };
      const may = (t: Awaited<ReturnType<NonNullable<typeof deps.cards.today>>>) => card.stage < 5 && !t.usedItToday && canSwipe(card, t, end);
      const today = await deps.cards.today(userId, card.id, day);
      counted = may(today) && (await deps.cards.saveSwipe(userId, card.id, { kind: 'use_it', day, at: now, before: { stage: card.stage, known: card.known, hard: card.hard, dueAt: card.dueAt }, after }, may));
      if (counted) stage = next.stage;
    }
    const follow: Choice[] = verdict.good && verdict.followUp ? [{ text: verdict.followUp, translation: null, action: null }] : [];
    const choices = verdict.good ? ending(s)(follow, lines.at(-1)!.text) : [s.choice('replyExample'), s.choice('replySkip')];
    const saved = await chat.kai.addTurn(userId, { user: text, kai: lines, options: choices.map((c) => c.text), choices, opening: false, notes: { add: [], drop: 0 }, word: null, ...(verdict.good ? {} : { sentenceCardId: card.id }) }, now);
    return { ok: true, ...saved, options: choices.map((c) => c.text), choices, action: null, review: { cardId: card.id, word: card.word, good: verdict.good, counted, stage } };
  }
}
