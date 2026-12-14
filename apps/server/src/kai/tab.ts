import { logAiFailure } from '../log.js';
import type { CardsStore, ProfilesStore } from '../app.js';
import { asksForExample } from '../llm/examples.js';
import { GAP, OpenerSchema, type AboutLearner, type OpenerInput, type OpenerWriter } from '../llm/kai-opener.js';
import { UseItSchema, type UseItJudge } from '../llm/use-it.js';
import { listedLanguage } from '../onboarding/languages.js';
import { reviewDay } from '../review/day.js';
import { applySwipe, canSwipe, stateOf } from '../review/srs.js';
import { streakDays } from '../review/summary.js';
import type { Choice } from './abilities/plan.js';
import { kaiTurn, MAX_TURNS_PER_DAY, type EndingMode, type KaiMessage, type KaiStore, type TurnResult } from './chat.js';
import type { KaiNotices } from './notice.js';
import { ENGLISH_SCRIPT, type ScriptReader } from './script.js';
import { learnedLines } from './one-language.js';
import { isSentenceTry } from './sentence-try.js';
import { withTaughtWords } from './taught-word.js';
import { dueTeach, NOTHING_TAUGHT, TEACH_KINDS, teachOf, type TeachWhat } from './teach.js';
import type { EventName, KaiTabStore, OpenerKind, OpenerRow, OpenerToSave, TabWord } from './tab-store.js';
import { planCefr } from '../plan/template.js';

// Round 5: the Kai tab (docs/v2/round-5.md A, docs/v2/contract.md 13). The daily opener, the dot, turns that always end
// with something to answer, a sentence Kai asked for that counts as a review, and the counting (A6).

// The kinds take turns in this order (the Kai chat review, 2026-12-07, proposal 10: more kinds, most fun first).
// `streak` is not in the turn: it comes on day 7, 30, 100, 200 and 365 of a streak, in place of the day's kind.
export const OPENER_KINDS: readonly OpenerKind[] = ['fun_fact', 'quiz', 'praise', 'about_day', 'which_right', 'culture', 'sentence', 'fill_gap', 'yesterday', 'new_word'];
export const STREAK_DAYS = [7, 30, 100, 200, 365];
// The openers the turn is counted from: the kinds, and a streak day (after it the turn starts again, as before build 12).
// A teaching moment is passed over: the kinds go on where they were.
const TURN_KINDS: readonly OpenerKind[] = [...OPENER_KINDS, 'streak'];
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
  cards: Pick<CardsStore, 'get' | 'today' | 'saveSwipe' | 'languages' | 'history'>;
  useItJudge: UseItJudge;
  teach?: boolean; // build 12 (94): false = the day's opener never teaches (tests of the kinds' turn). Left out = it does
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
const turnBy = <T>(list: T[], key: string) => {
  const n = hash(key) % list.length;
  return [...list.slice(n), ...list.slice(0, n)];
};
// A 3-meaning quiz on one of the words (the first that has 2 other meanings), with buttons in a steady order.
function quizOf(words: TabWord[], pool: TabWord[], key: string): { word: TabWord; choices: Choice[] } | null {
  for (const w of pool) {
    const wrong = [...new Set(words.filter((o) => o.cardId !== w.cardId && !same(o.translation, w.translation)).map((o) => o.translation))].slice(0, 2);
    if (wrong.length < 2) continue;
    return { word: w, choices: turnBy([w.translation, ...wrong], `${key}${w.cardId}`).map((text) => ({ text, translation: null, action: null })) };
  }
  return null;
}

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
  type MakeCtx = { languages: { learning: string; own: string }; userId: string; s: Scripts; input: Omit<OpenerInput, 'kind'>; words: TabWord[]; last: OpenerRow | null; day: string; now: Date; about: AboutLearner; streak: number; job: string | null };
  // The fixed new-word opener; a learner with a job also gets "A word for my job".
  const newWord = (c: MakeCtx): OpenerToSave => ({
    day: c.day, kind: 'new_word', answer: null, card: false, sentence: false, word: null,
    lines: [c.s.line('openerNewWord')],
    choices: [c.s.choice('openerNewWordYes'), ...(c.job ? [c.s.choice('openerNewWordJob')] : []), c.s.choice('openerNewWordNo')],
  });
  // Build 12 (94): a teaching moment. Fixed lines with suggestion chips, no model call. The learner's answer goes to
  // Kai, who gives the word card or the deck idea (src/kai/abilities/tab.ts).
  const teach = (what: TeachWhat, c: MakeCtx): OpenerToSave => ({
    day: c.day, kind: TEACH_KINDS[what], answer: null, card: false, sentence: false, word: null,
    lines: [c.s.line(what === 'add_word' ? 'teachWord' : 'teachDeck')],
    choices: what === 'add_word' ? [...(c.job ? [c.s.choice('openerNewWordJob')] : []), c.s.choice('teachWordSurprise'), c.s.choice('teachLater')] : [c.s.choice('teachDeckTravel'), c.s.choice('teachDeckFood'), c.s.choice('teachDeckWork')],
  });
  // When the model fails: a quiz the server makes with no model call, or the new-word opener when there is no quiz.
  const fallback = (c: MakeCtx): OpenerToSave => {
    const q = quizOf(c.words, c.words, c.day);
    if (!q) return newWord(c);
    return { day: c.day, kind: 'quiz', word: q.word, answer: q.word.translation, lines: [c.s.line('tabQuizAsk', { word: q.word.word })], choices: q.choices, card: false, sentence: false };
  };

  // The opener of one kind, or null when it cannot be made for this learner (then the next kind is tried).
  async function make(kind: OpenerKind, c: MakeCtx): Promise<OpenerToSave | null> {
    const base = { day: c.day, kind, answer: null as string | null, card: false, sentence: false };
    if (kind === 'new_word') return newWord(c);
    if (kind === 'teach_word' || kind === 'teach_deck') return null; // made by `teach`, never by the writer
    // A word not used by the last opener, when there is another.
    const fresh = c.words.filter((w) => !c.last?.cardId || w.cardId !== c.last.cardId);
    const pool = fresh.length ? fresh : c.words;
    const due = pool.find((w) => w.due) ?? pool[0]; // due today when possible, Hard first (the order of `words`)
    let word: TabWord | undefined;
    let answer: string | null = null;
    let fixed: Choice[] = []; // buttons the server makes (quiz, which_right, fill_gap)
    let praise: OpenerInput['praise'];
    if (kind === 'fun_fact' || kind === 'culture' || kind === 'about_day') word = pool[0];
    if (kind === 'sentence' || kind === 'which_right') word = due;
    if (kind === 'quiz') {
      const q = quizOf(c.words, pool, c.day);
      if (q) {
        word = q.word;
        fixed = q.choices;
        answer = q.word.translation;
      }
    }
    if (kind === 'fill_gap' && due) {
      const others = [...new Set(c.words.filter((o) => o.cardId !== due.cardId && !same(o.word, due.word)).map((o) => o.word))].slice(0, 2);
      if (others.length === 2) {
        word = due;
        answer = due.word;
        fixed = turnBy([due.word, ...others], `${c.day}${due.cardId}`).map((text) => ({ text, translation: null, action: null }));
      }
    }
    if (kind === 'praise') {
      const p = await store.progress(c.userId);
      if (p.learned < PRAISE_MIN_WORDS || c.words.length < 2) return null;
      const weeks = Math.max(1, Math.ceil((c.now.getTime() - (p.since ?? c.now).getTime()) / WEEK_MS));
      praise = { learned: p.learned, weeks, words: [c.words[0]!.word, c.words[1]!.word] };
    }
    if (kind === 'yesterday' && !c.about.lastTalk?.some((m) => m.from === 'user')) return null;
    if (kind === 'streak' && !c.streak) return null;
    const wordless = kind === 'praise' || kind === 'yesterday' || kind === 'streak';
    if (!wordless && !word) return null;
    const input: OpenerInput = { ...c.input, kind, about: c.about, ...(word ? { word: { word: word.word, translation: word.translation, example: word.example } } : {}), ...(praise ? { praise } : {}), ...(kind === 'streak' ? { streak: c.streak } : {}) };
    const written = OpenerSchema.parse(await deps.writer.write(input)); // a failed call or a wrong shape: the caller falls back
    // 2026-12-14: a line written in the learner's own language is not shown as its own bubble (src/kai/one-language.ts).
    let lines = learnedLines(written.lines, { learning: c.languages.learning, own: c.languages.own });
    let choices: Choice[] = written.choices.map((x) => ({ text: x.text, translation: x.translation || null, action: null }));
    // The model's numbers must be the server's: any other number, or no count at all, and the fixed line is used.
    // Numbers the learner gave us ("IELTS 7.5" in the goal) may be named too.
    const theirs = [c.about.goal, c.about.job, ...(c.about.notes ?? [])].flatMap((t) => (t ? (westernDigits(t).match(/\d+/g) ?? []) : []));
    const numbers = () => lines.flatMap((l) => westernDigits(l.text).match(/\d+/g) ?? []).filter((n) => !theirs.includes(n));
    if (praise) {
      const allowed = new Set([String(praise.learned), String(praise.weeks)]);
      if (!numbers().includes(String(praise.learned)) || numbers().some((n) => !allowed.has(n))) {
        lines = [c.s.line('openerPraise', { count: praise.learned, first: praise.words[0], second: praise.words[1] })];
        choices = [c.s.choice('openerPraiseTry'), c.s.choice('tabQuiz')];
      }
    }
    if (kind === 'streak' && (!numbers().includes(String(c.streak)) || numbers().some((n) => n !== String(c.streak)))) throw new Error('streak: wrong number');
    if (kind === 'which_right') {
      const right = written.right?.replaceAll('**', '').trim();
      const wrong = written.wrong?.replaceAll('**', '').trim();
      if (!right || !wrong || same(right, wrong) || right.length > 40 || wrong.length > 40) throw new Error('which_right: no two sentences');
      answer = right;
      fixed = turnBy([right, wrong], `${c.day}${word!.cardId}`).map((text) => ({ text, translation: null, action: null }));
    }
    // A gap opener must have the gap and must not give the word away.
    if (kind === 'fill_gap' && (!lines.some((l) => l.text.includes(GAP)) || lines.some((l) => plain(l.text).toLowerCase().includes(word!.word.toLowerCase())))) throw new Error('fill_gap: no gap');
    if (fixed.length) choices = fixed;
    else if (choices.length < 2) choices = ending(c.s)(choices, '', kind === 'sentence' ? 'sentence' : 'talk');
    return { ...base, word: word ?? null, answer, lines, choices: choices.slice(0, 3), card: kind === 'fun_fact' || kind === 'sentence' || kind === 'culture' || kind === 'about_day', sentence: kind === 'sentence' };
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
        const dayStart = new Date(end.getTime() - DAY_MS);
        const [s, words, last, name, known, history, newest, taught] = await Promise.all([
          scripts(profile.learningLanguage, profile.nativeLanguage), store.words(userId, end, day), store.lastBefore(userId, day, TURN_KINDS), store.name(userId),
          store.about(userId, dayStart).catch(() => ({ occupation: null, notes: [], lastTalk: [] })),
          deps.cards.history ? deps.cards.history(userId, day).catch(() => null) : null,
          store.lastBefore(userId, day),
          store.teaching(userId).catch(() => NOTHING_TAUGHT),
        ]);
        const streak = history ? streakDays(history.days, day) : 0;
        const about: AboutLearner = {
          goal: profile.goalOther || profile.goal,
          ...(known.occupation ? { job: known.occupation } : {}),
          ...(profile.interests.length ? { interests: profile.interests } : {}),
          ...(known.notes.length ? { notes: known.notes } : {}),
          ...(known.lastTalk.length ? { lastTalk: known.lastTalk } : {}),
        };
        // The name every other day only: openers all started "Hola, NAME" (the Kai chat review).
        const withName = Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY_MS) % 2 === 0;
        const c = {
          languages: { learning: profile.learningLanguage, own: profile.nativeLanguage }, userId, s, words, last, day, now, about, job: known.occupation,
          streak: STREAK_DAYS.includes(streak) ? streak : 0,
          input: { learningLanguage: listedLanguage(profile.learningLanguage)?.name ?? profile.learningLanguage, nativeLanguage: listedLanguage(profile.nativeLanguage)?.name ?? profile.nativeLanguage, cefr: planCefr(profile), name: withName ? name : null },
        };
        // A streak day (7, 30, 100…) comes first. Else the kinds take turns after the last one; a kind that cannot be
        // made is skipped. The model failing gives a quiz the server makes (or, with no quiz, the new-word opener).
        const from = last ? OPENER_KINDS.indexOf(last.kind) + 1 : 0;
        const kinds = [...(c.streak && newest?.kind !== 'streak' ? ['streak' as const] : []), ...OPENER_KINDS.map((_, i) => OPENER_KINDS[(from + i) % OPENER_KINDS.length]!)];
        // Build 12 (94): a teaching moment takes the day's place, never on a streak day. The kinds go on with their
        // turn the next day. Day 1 (Hamid, 2026-12-09): the learner's first opener ever is always a teaching moment
        // (the app asks for it right after onboarding), even when Kai taught something less than 2 days ago.
        const firstDay = !newest;
        const lesson = deps.teach !== false && (firstDay || !kinds.includes('streak')) ? dueTeach(taught, now, { firstDay }) : null;
        let made: OpenerToSave | null = lesson ? teach(lesson, c) : null;
        for (const kind of kinds) {
          if (made) break;
          try {
            made = await make(kind, c);
          } catch (error) {
            logAiFailure('kai-opener', userId, error);
            made = fallback(c); // the model failed or wrote a wrong shape
          }
        }
        const saved = await store.save(userId, made!, now);
        row = saved.opener;
        removed = saved.removed;
        if (saved.made) await count(userId, 'opener_shown', { kind: row.kind }, now);
        const taughtNow = saved.made ? teachOf(row.kind) : null;
        if (taughtNow) await count(userId, 'taught', { what: taughtNow, by: 'opener' }, now);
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
    // Build 12. manyWords (93): the app can show several words under one line. cardId (95): the learner opened Kai from
    // this card (the Kai button on its back); Kai's line about the word is saved before theirs, and Kai knows the word.
    async turn(chat: ChatDeps, userId: string, text: string, now: Date, opts: { asked?: 'add_word' | 'make_deck'; zone?: string; manyWords?: boolean; cardId?: string } = {}): Promise<TurnResult> {
      const profile = await chat.profiles.get(userId);
      if (!profile) return { ok: false, error: 'no_profile' };
      const [s, newest] = await Promise.all([scripts(profile.learningLanguage, profile.nativeLanguage), store.newest(userId)]);
      const kaiLine = newest?.from === 'kai' ? newest : null;
      // 2026-12-14: an app with the translation switch on shows an option in the learner's own language and sends that
      // label. It is still a tap on that option: `said` is the option as Kai wrote it, for everything the server matches.
      const offered = kaiLine?.choices?.find((c) => same(c.text, text) || (!!c.translation && same(c.translation, text)));
      const tapped = kaiLine ? !!offered || kaiLine.options.some((o) => same(o, text)) : false;
      const said = offered?.text ?? text;
      const opener = kaiLine?.openerId ? await store.openerById(userId, kaiLine.openerId) : null;
      const answering = opener && !opener.answered && !opts.asked && !opts.cardId ? opener : null;
      const about = opts.cardId && !opts.asked ? await deps.cards.get(userId, opts.cardId).catch(() => null) : null;
      const many = opts.manyWords ? { manyWords: true } : {};
      // A sentence ask ends with the day: the next day's "hi" is a new talk, not an answer to it.
      const askToday = kaiLine?.sentenceCardId && reviewDay(kaiLine.createdAt, opts.zone).day === reviewDay(now, opts.zone).day ? kaiLine.sentenceCardId : null;

      // "Quiz me" is a quiz in the chat, made and answered by the server with no model call; "Practice in Review"
      // goes to Review (the Kai chat review, proposal 3: "Quiz me" opened Review 17 of 17 times).
      const says = (...keys: string[]) => keys.some((k) => [s.choice(k).text, s.choice(k).translation ?? '', ENGLISH_SCRIPT[k] ?? ''].some((t) => same(said, t) || same(text, t)));
      let result: TurnResult | null = null;
      const own = !opts.asked && !about; // not an answer to a question the app showed itself
      if (own && kaiLine?.quizCardId && tapped) result = await quizAnswer(chat, s, userId, kaiLine.quizCardId, text, said, now);
      else if (own && says('tabQuiz', 'tabQuizAgain')) result = await chatQuiz(chat, s, userId, text, now, opts.zone);
      else if (own && (says('tabPracticeNow') || same(text, 'Practice in Review'))) result = await fixedTurn(chat, userId, text, now, [s.line('tabGoPractice')], [], 'review');
      if (result) {
        /* the server answered */
      } else if (askToday && !tapped && own) result = await judge(chat, s, userId, askToday, text, now, opts.zone, many);
      else {
        // Kai asked for a sentence today and this text is a tap, not the sentence: Kai knows it still waits for one.
        const waits = askToday && own ? await deps.cards.get(userId, askToday).catch(() => null) : null;
        const asked = opts.asked ? s.line(opts.asked === 'add_word' ? 'tabAskWord' : 'tabAskDeck') : about ? { ...s.line('tabAboutWord', { word: about.word }), cardId: about.id } : undefined;
        result = await kaiTurn(chat, userId, text, now, {
          zone: opts.zone,
          tab: {
            context: { ...(answering ? { opener: { kind: answering.kind, tapped, ...(answering.word ? { word: answering.word } : {}), ...(answering.answer ? { answer: answering.answer } : {}) } } : {}), ...(opts.asked ? { asked: opts.asked } : {}), ...many, ...(about ? { card: { word: about.word, translation: about.translation } } : {}), ...(waits ? { sentenceAsk: { word: waits.word } } : {}) },
            ...(asked ? { asked } : {}),
            ending: ending(s),
            owned: (word) => store.owned(userId, word),
            addLine: (word) => s.line('tabAddWord', { word }),
            addWordsLine: (n) => s.line('tabAddWords', { count: n }),
            cardOf: (word) => store.cardOf(userId, word),
          },
        });
      }
      if (result.ok && answering && (await store.answered(userId, answering.id, now).catch(() => false))) await count(userId, 'opener_answered', { kind: answering.kind, how: tapped ? 'tapped' : 'typed' }, now);
      return result;
    },
  };

  // A turn the server writes itself (no model): saved like any turn.
  async function fixedTurn(chat: ChatDeps, userId: string, text: string, now: Date, lines: { text: string; translation: string }[], choices: Choice[], action: 'review' | null, quizCardId?: string): Promise<TurnResult> {
    if ((await chat.kai.userTurnsSince(userId, new Date(now.getTime() - DAY_MS))) >= MAX_TURNS_PER_DAY) return { ok: false, error: 'too_many_messages' };
    const options = choices.map((c) => c.text);
    const saved = await chat.kai.addTurn(userId, { user: text, kai: lines, options, choices, opening: false, notes: { add: [], drop: 0 }, word: null, ...(quizCardId ? { quizCardId } : {}) }, now);
    return { ok: true, ...saved, options, choices, action };
  }
  // "Quiz me": 3 meanings of one of the learner's words (due first), a different word each time. Null: too few words.
  async function chatQuiz(chat: ChatDeps, s: Scripts, userId: string, text: string, now: Date, zone?: string): Promise<TurnResult | null> {
    const { day, end } = reviewDay(now, zone);
    const words = await store.words(userId, end, day);
    const due = [...words.filter((w) => w.due), ...words.filter((w) => !w.due)];
    const q = quizOf(words, turnBy(due.slice(0, 8), now.toISOString()), now.toISOString());
    if (!q) return null;
    return fixedTurn(chat, userId, text, now, [s.line('tabQuizAsk', { word: q.word.word })], q.choices, null, q.word.cardId);
  }
  // A tap on a meaning of the chat quiz: right or not, the meaning, then "Another quiz" and "Practice in Review".
  async function quizAnswer(chat: ChatDeps, s: Scripts, userId: string, cardId: string, text: string, said: string, now: Date): Promise<TurnResult | null> {
    const card = await deps.cards.get(userId, cardId);
    if (!card) return null;
    const line = s.line(same(said, card.translation) ? 'tabQuizRight' : 'tabQuizWrong', { word: card.word, meaning: card.translation });
    return fixedTurn(chat, userId, text, now, [line], [s.choice('tabQuizAgain'), s.choice('tabPracticeNow')], null);
  }

  // The learner's sentence with the word Kai asked for. A good one counts like a Got it: once a day, only for a word
  // of today's round (the same rule as Use it in Review). A bad one keeps asking.
  async function judge(chat: ChatDeps, s: Scripts, userId: string, cardId: string, text: string, now: Date, zone?: string, many: { manyWords?: boolean } = {}): Promise<TurnResult> {
    if ((await chat.kai.userTurnsSince(userId, new Date(now.getTime() - DAY_MS))) >= MAX_TURNS_PER_DAY) return { ok: false, error: 'too_many_messages' };
    const card = await deps.cards.get(userId, cardId);
    // No such card any more: a normal turn. A typed ask for an example ("another example") is not a try, nor is a
    // greeting, a thanks or a "later" (isSentenceTry): Kai answers it and keeps asking for the sentence.
    const notATry = card ? asksForExample(text, card.word) || !isSentenceTry(text, card.word) : false;
    if (!card || notATry) return kaiTurn(chat, userId, text, now, { tab: { context: { ...many, ...(card && notATry ? { sentenceAsk: { word: card.word } } : {}) }, ending: ending(s), owned: (w) => store.owned(userId, w), addLine: (w) => s.line('tabAddWord', { word: w }), addWordsLine: (n) => s.line('tabAddWords', { count: n }), cardOf: (w) => store.cardOf(userId, w), ...(notATry ? { keepAsking: cardId } : {}) } });
    let verdict;
    try {
      const { learningLanguage, nativeLanguage } = await deps.cards.languages(userId);
      verdict = UseItSchema.parse(await deps.useItJudge.check({ word: card.word, translation: card.translation, sentence: text, learningLanguage, nativeLanguage, chat: 'target' }));
    } catch (error) {
      logAiFailure('kai-sentence', userId, error);
      return { ok: false, error: 'kai_unavailable' };
    }
    const translations = verdict.translations && verdict.translations.length === verdict.lines.length ? verdict.translations : null;
    // Build 23: a translation that lost the practiced word shows the line itself.
    const lines = withTaughtWords(verdict.lines.map((l, i) => ({ text: l, translation: plain(translations?.[i] || l) })), [card.word]);
    let counted = false;
    let stage = card.stage;
    if (verdict.good && deps.cards.today && deps.cards.saveSwipe) {
      const { day, end } = reviewDay(now, zone);
      const next = applySwipe(card, 'got_it', now);
      const after = stateOf(next);
      const may = (t: Awaited<ReturnType<NonNullable<typeof deps.cards.today>>>) => card.stage < 5 && !t.usedItToday && canSwipe(card, t, end);
      const today = await deps.cards.today(userId, card.id, day);
      counted = may(today) && (await deps.cards.saveSwipe(userId, card.id, { kind: 'use_it', day, at: now, before: stateOf(card), after }, may));
      if (counted) stage = next.stage;
    }
    const follow: Choice[] = verdict.good && verdict.followUp ? [{ text: verdict.followUp, translation: null, action: null }] : [];
    const choices = verdict.good ? ending(s)(follow, lines.at(-1)!.text) : [s.choice('replyExample'), s.choice('replySkip')];
    const saved = await chat.kai.addTurn(userId, { user: text, kai: lines, options: choices.map((c) => c.text), choices, opening: false, notes: { add: [], drop: 0 }, word: null, ...(verdict.good ? {} : { sentenceCardId: card.id }) }, now);
    return { ok: true, ...saved, options: choices.map((c) => c.text), choices, action: null, review: { cardId: card.id, word: card.word, good: verdict.good, counted, stage } };
  }
}
