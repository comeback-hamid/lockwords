import { logAiFailure } from '../log.js';
import type { CardsStore, ProfilesStore } from '../app.js';
type Profile = NonNullable<Awaited<ReturnType<ProfilesStore['get']>>>;
import { asksForExample } from '../llm/examples.js';
import { fixtureNoteChecker, fixtureNoteWriter, type NoteChecker, type NoteWriter } from '../llm/kai-note.js';
import { GAP, OpenerSchema, type AboutLearner, type OpenerInput, type OpenerWriter } from '../llm/kai-opener.js';
import { UseItSchema, type UseItJudge } from '../llm/use-it.js';
import { listedLanguage } from '../onboarding/languages.js';
import { reviewDay } from '../review/day.js';
import { applySwipe, canSwipe, stateOf } from '../review/srs.js';
import { streakDays } from '../review/summary.js';
import type { Choice } from './abilities/plan.js';
import { kaiTurn, MAX_TURNS_PER_DAY, type EndingMode, type KaiMessage, type KaiStore, type TurnResult } from './chat.js';
import { noteBand, pickNote, pickWordNote, type NoteBand, type NotePick } from './note.js';
import { endOptions, fillFor, GO_ON, noteOptions, type EndContext, type Opt, type ScriptOpt } from './options.js';
import { closes, GO_ON_TURNS, nextTurns } from './stop.js';
import { inlineNoteJobs, type NoteJobs } from './note-jobs.js';
import { makeNote, NOTE_JOB_MS, safeNote, type MadeNote } from './note-make.js';
import type { KaiNotices } from './notice.js';
import { ENGLISH_SCRIPT, type ScriptReader } from './script.js';
import { labelledChoices, learnedLines } from './one-language.js';
import { isSentenceTry } from './sentence-try.js';
import { keepSentences, translationsWithSentences } from './example-line.js';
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

export const OPEN_WAIT_MS = 25_000; // POST /v1/kai/opener waits this long for the job, then gives the safe note
const POLL_MS = 400;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export type OpenerOut = { opener: { id: string; kind: OpenerKind; day: string; answered: boolean; word?: string; cardId?: string; noteKind?: string; asks?: boolean } | null; messages: KaiMessage[]; removed: string[] };
// note (Kai chat step 1): making = today's message is being made · ready = made and not read · read. Null: no profile,
// or the daily note is switched off (KAI_NOTE=false).
export type DotOut = { dot: boolean; opener: 'new' | 'waiting' | null; notice: boolean; note: 'making' | 'ready' | 'read' | null };
type ChatDeps = Parameters<typeof kaiTurn>[0];
export type KaiTab = ReturnType<typeof createKaiTab>;

export type KaiTabDeps = {
  store: KaiTabStore;
  writer: OpenerWriter;
  script: ScriptReader;
  cards: Pick<CardsStore, 'get' | 'today' | 'saveSwipe' | 'languages' | 'history'>;
  useItJudge: UseItJudge;
  // Kai chat step 1, the daily note. note: false = the kinds from before take turns (KAI_NOTE=false). The writer and
  // the checker are the stand-ins when left out (tests). noteJobs: the queue; left out = jobs run in this process.
  note?: boolean;
  noteWriter?: NoteWriter;
  noteChecker?: NoteChecker;
  noteJobs?: NoteJobs;
  waitMs?: number; // how long `open` waits for the job (tests)
  // Kai chat step 1, part B (the talk after the note): typed options, never a dead end, the good stop. false = the
  // endings from before (KAI_TALK=false). Left out = on.
  talk?: boolean;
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
    const choice = (key: string, values: Record<string, string | number> = {}): Choice => ({ text: plain(fill(l[key] ?? '', values)), translation: plain(fill(n[key] ?? '', values)), action: null });
    return { line, choice };
  };
  type Scripts = Awaited<ReturnType<typeof scripts>>;
  // Every Kai tab answer ends with a question, or 2 or more options: fixed ones fill up. After a sentence ask they are
  // "Show me an example" and "Skip this word"; else "Tell me more" and "Quiz me". `moves`: the app leaves the chat (Review)
  // or a plan change starts, so nothing is added.
  const talkOn = deps.talk !== false;
  const toChoice = (s: Scripts, o: Opt): Choice => ('key' in o ? { ...s.choice(o.key, o.values ?? {}), kind: o.kind } : { text: o.text, translation: o.kind === 'about' ? null : o.translation, action: null, kind: o.kind }); // 'about' is the learner's own sentence: never translated (2026-12-15)
  const textOf = (s: Scripts) => (o: ScriptOpt) => s.choice(o.key, o.values ?? {}).text;
  // Part B (design D11): every Kai tab answer has 2 or 3 options, also when its last line asks; an option that is only
  // a thanks or an OK is dropped; the fill fits what just happened (src/kai/options.ts). `moves`: nothing.
  // With `talk: false` the rule from before: a question, or 2 or more options, filled with fixed ones.
  const ending = (s: Scripts, band: NoteBand = 'mid') => (choices: Choice[], last: string, mode: EndingMode = 'talk') => {
    if (talkOn) {
      const context: EndContext = mode === 'sentence' ? 'ask' : mode;
      // An option the model wrote keeps its shape (no kind: the model answers its tap, as before).
      return endOptions(choices, context, band, textOf(s)).map((o) => (o.kind === 'model' ? (choices.find((c) => same(c.text, o.text)) ?? { text: o.text, translation: o.translation, action: null }) : toChoice(s, o)));
    }
    if (mode === 'moves' || asks(last) || choices.length >= 2) return choices;
    const out = [...choices];
    const fill = mode === 'sentence' ? [s.choice('replyExample'), s.choice('replySkip')] : mode === 'word' ? [s.choice('tabUseIt'), s.choice('tabQuiz')] : [s.choice('tabMore'), s.choice('tabQuiz')];
    for (const c of fill) if (out.length < 2 && !out.some((o) => same(o.text, c.text))) out.push(c);
    return out;
  };
  // Kai's fixed options as the model may write them, in the learned language or in English, with the learner's own line.
  const OPTION_KEYS = ['noteExample', 'replyExample', 'tabAnotherExample', 'tabUseIt', 'tabAnotherWay', 'tabBetterWay', 'noteGap', 'tabQuiz', 'tabQuizAgain', 'tabMore', 'tabTryAgain', 'tabAnotherWord', 'tabGoOn', 'tabPracticeNow', 'replySkip', 'openerPraiseTry'];
  const WORD_OPTION_KEYS = ['tabWordSentence', 'noteQuiz'];
  const between = (said: string, template: string) => {
    const [before = '', after = ''] = template.replace(/[.!…]+$/u, '').split('\u0000');
    const low = said.toLowerCase();
    return template.includes('\u0000') && said.length > before.length + after.length && low.startsWith(before.toLowerCase()) && low.endsWith(after.toLowerCase()) ? said.slice(before.length, said.length - after.length).trim() : '';
  };
  const knownOption = (s: Scripts) => (text: string) => {
    const said = text.replace(/[.!…]+$/u, '');
    const key = OPTION_KEYS.find((k) => same(s.choice(k).text, said) || same(ENGLISH_SCRIPT[k] ?? '', said));
    // The ones that name a word: "Make a sentence with a bug".
    const [withWord, word] = key ? [] : (WORD_OPTION_KEYS.flatMap((k) => [s.choice(k, { word: '\u0000' }).text, plain(ENGLISH_SCRIPT[k] ?? '').replace('{word}', '\u0000')].map((t) => [k, between(said, t)] as const)).find(([, w]) => w) ?? []);
    const own = key ? s.choice(key) : withWord && word ? s.choice(withWord, { word }) : null;
    return own?.translation && !same(own.translation, own.text) ? own.translation : null;
  };
  const noteOn = deps.note !== false;
  const ownJobs = inlineNoteJobs((job, error) => logAiFailure('kai-note-job', job.userId, error));
  const jobs: NoteJobs = deps.noteJobs ?? ownJobs;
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
    if (kind === 'teach_word' || kind === 'teach_deck' || kind === 'note') return null; // made by `teach` and by the note chain, never by this writer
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
    // 2026-12-15: a sentence in it is never translated, and neither is a button that helps the learner write one.
    const languages = { learning: c.languages.learning, own: c.languages.own };
    const named = word ? [word.word] : [];
    let lines: { text: string; translation: string }[] = keepSentences(learnedLines(written.lines.map((l) => ({ ...l, example: undefined })), languages), { words: named });
    let choices: Choice[] = labelledChoices(written.choices.map((x) => ({ text: x.text, translation: x.translation || null, action: null })), { ...languages, lines: lines.map((l) => l.text), words: named, asksSentence: kind === 'sentence', known: knownOption(c.s) });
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

  // ---- Kai chat step 1, part A: the daily note (openspec/changes/kai-daily-note) ----
  type Gathered = Awaited<ReturnType<typeof gather>>;
  // What today's message is (src/kai/note.ts `pickNote`), from the database only.
  async function pickToday(g: Gathered, userId: string, now: Date) {
    const dayStart = new Date(g.end.getTime() - DAY_MS);
    const [past, progress, typed] = await Promise.all([store.past(userId, g.day), store.progress(userId), store.typed(userId, new Date(dayStart.getTime() - DAY_MS), dayStart).catch(() => false)]);
    const firstDay = past.length === 0;
    const lesson = deps.teach !== false ? dueTeach(g.taught, now, { firstDay }) : null;
    const input = { day: g.day, cefr: g.c.input.cefr, streak: g.c.streak, lesson, firstDay, learned: progress.learned, typedDayBefore: typed, past, words: g.c.words };
    return { pick: pickNote(input), input, learned: progress.learned };
  }
  // The options under a note. One that asks for a sentence: an example, or skip. Else: an example (the safe note
  // shows one already), make a sentence (from A2), a quiz. Part B replaces these by typed options.
  // The options under a note. Part B (design D10): the one-tap example, then "try it", then one more (noteOptions).
  const noteChoices = (s: Scripts, cefr: string | null, n: MadeNote, day: string, words: TabWord[]): Choice[] => {
    if (talkOn) {
      const second = n.second && !words.some((w) => same(w.word, n.second!.word)) ? n.second.word : null;
      return noteOptions({ band: noteBand(cefr), asks: n.asks, example: n.kind !== 'safe' && !!n.example, word: n.word.word, second, about: n.about, day }).map((o) => toChoice(s, o));
    }
    if (n.asks) return [s.choice('replyExample'), s.choice('replySkip')];
    const low = noteBand(cefr) === 'low';
    const out = [...(n.kind !== 'safe' && n.example ? [s.choice('noteExample')] : []), ...(low ? [] : [s.choice('tabWordSentence', { word: n.word.word })]), s.choice('tabQuiz')];
    return out.length >= 2 ? out : [s.choice('tabMore'), ...out];
  };
  // After the note's example: "try it" with the word (a sentence from A2, the gap below), and one more.
  const afterExample = (s: Scripts, cefr: string | null, word: string): Choice[] => {
    const low = noteBand(cefr) === 'low';
    if (talkOn) return (low || !word ? fillFor('example', noteBand(cefr)) : [{ kind: 'sentence', key: 'tabWordSentence', values: { word } } as const, ...fillFor('example', 'mid').slice(1)]).map((o) => toChoice(s, o));
    return low || !word ? [s.choice('tabMore'), s.choice('tabQuiz')] : [s.choice('tabWordSentence', { word }), s.choice('tabQuiz')];
  };
  const noteToSave = (g: Gathered, n: MadeNote): OpenerToSave => ({
    day: g.day, kind: 'note', answer: null, card: false, sentence: n.asks,
    word: g.c.words.find((w) => w.cardId === n.word.cardId) ?? null,
    // The safe note ends with the card's own example: a sentence is never translated.
    lines: keepSentences(n.lines.map((l) => ({ ...l, example: n.example && l.text === n.example.text ? l.text : undefined })), { words: [n.word.word] }),
    choices: noteChoices(g.c.s, g.c.input.cefr, n, g.day, g.c.words),
    note: { kind: n.kind, asks: n.asks, check: n.check, secondWord: n.second?.word ?? null, extras: { example: n.example, second: n.second, about: n.about } },
  });
  // Today's message for a pick. quick: no model call at all (the job was too slow): a word note is the safe note,
  // and a streak, praise or pick-up day gets a word note.
  async function build(g: Gathered, userId: string, picked: Awaited<ReturnType<typeof pickToday>>, deadline: number, quick = false): Promise<OpenerToSave> {
    const c = g.c;
    let p: NotePick = picked.pick;
    let down = quick;
    if (p.what === 'lesson') return teach(p.lesson, c);
    if (p.what === 'streak' || p.what === 'praise' || p.what === 'yesterday') {
      let made: OpenerToSave | null = null;
      if (!quick) {
        try {
          made = await make(p.what, c);
        } catch (error) {
          logAiFailure('kai-opener', userId, error);
          down = true; // the model failed: no second model for the same message
        }
      }
      if (made) return made;
      p = pickWordNote(picked.input);
    }
    if (p.what !== 'note') return newWord(c);
    const safeLine = (word: string) => c.s.line('noteFallback', { word });
    if (down) return noteToSave(g, safeNote(p.candidates[0]!, safeLine, 0, quick ? 'too slow' : 'the model failed'));
    const given = picked.input.past.filter((m) => m.kind === 'note' && m.word).slice(0, 30).map((m) => ({ word: m.word!, kind: m.noteKind ?? 'note' }));
    const made = await makeNote(
      { writer: deps.noteWriter ?? fixtureNoteWriter, checker: deps.noteChecker ?? fixtureNoteChecker, onFail: (what, error) => logAiFailure(`kai-note-${what}`, userId, error) },
      { kind: p.kind, next: p.next, asks: p.asks, candidates: p.candidates, cefr: c.input.cefr, learningLanguage: c.input.learningLanguage, nativeLanguage: c.input.nativeLanguage, languages: c.languages, name: c.input.name, about: c.about, given, safeLine, deadline },
    );
    return noteToSave(g, made);
  }
  // Saves today's message (the first save wins) and counts it.
  async function keep(userId: string, made: OpenerToSave, learned: number, at: Date) {
    const saved = await store.save(userId, { ...made, keepRead: true, learned }, at);
    if (!saved.made) return saved.opener;
    const row = saved.opener;
    await count(userId, 'opener_shown', { kind: row.kind, ...(row.noteKind ? { noteKind: row.noteKind } : {}) }, at);
    if (made.note) await count(userId, 'note_checked', { kind: made.note.kind, verdict: made.note.check.verdict, tries: made.note.check.tries }, at);
    if (saved.read) await count(userId, 'note_read', { kind: row.noteKind ?? row.kind }, at);
    const taughtNow = teachOf(row.kind);
    if (taughtNow) await count(userId, 'taught', { what: taughtNow, by: 'opener' }, at);
    return row;
  }
  // The job: today's message, made once. `savedAt`: the real queue saves at the time the note is ready.
  async function makeToday(profiles: ProfilesStore, userId: string, now: Date, zone?: string, savedAt: () => Date = () => now): Promise<void> {
    const profile = await profiles.get(userId);
    if (!profile || (await store.opener(userId, reviewDay(now, zone).day))) return;
    const g = await gather(profile, userId, now, zone);
    const picked = await pickToday(g, userId, now);
    const made = await build(g, userId, picked, Date.now() + NOTE_JOB_MS);
    await keep(userId, made, picked.learned, savedAt());
  }
  const startJob = (profiles: ProfilesStore, userId: string, now: Date, zone?: string) => jobs.start({ userId, day: reviewDay(now, zone).day, ...(zone ? { zone } : {}) }, () => makeToday(profiles, userId, now, zone));
  // POST /v1/kai/opener with the daily note: starts the job and waits for it, 25 s at most; then the safe note.
  async function openNote(profiles: ProfilesStore, kai: KaiStore, profile: Profile, userId: string, now: Date, zone?: string): Promise<OpenerOut> {
    const { day } = reviewDay(now, zone);
    let row = await store.opener(userId, day);
    if (!row) {
      const wait = deps.waitMs ?? OPEN_WAIT_MS;
      const until = Date.now() + wait;
      const started = await startJob(profiles, userId, now, zone).catch((error): { done?: Promise<void> } => (logAiFailure('kai-note-job', userId, error), {}));
      if (started.done) await Promise.race([started.done, sleep(wait)]);
      else while (Date.now() < until && !(await store.opener(userId, day))) await sleep(POLL_MS);
      row = await store.opener(userId, day);
      if (!row) {
        const g = await gather(profile, userId, now, zone);
        const picked = await pickToday(g, userId, now);
        row = await keep(userId, await build(g, userId, picked, 0, true), picked.learned, deps.noteJobs ? new Date() : now);
      }
    }
    const messages = (await kai.byIds?.(userId, row.messageIds)) ?? [];
    return { opener: { id: row.id, kind: row.kind, day: row.day, answered: row.answered, ...(row.word ? { word: row.word } : {}), ...(row.cardId ? { cardId: row.cardId } : {}), ...(row.noteKind ? { noteKind: row.noteKind, asks: row.asks } : {}) }, messages, removed: row.replaced };
  }

  // Everything a day's message is made from: the learner's words, what Kai knows about them, the messages before.
  async function gather(profile: Profile, userId: string, now: Date, zone?: string) {
    const { day, end } = reviewDay(now, zone);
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
    return { c, last, newest, taught, day, end };
  }

  return {
    // POST /v1/kai/opener: today's opener, made once (the first time the tab is opened that day).
    async open(profiles: ProfilesStore, kai: KaiStore, userId: string, now: Date, zone?: string): Promise<OpenerOut> {
      const profile = await profiles.get(userId);
      if (!profile) return { opener: null, messages: [], removed: [] };
      if (noteOn) return openNote(profiles, kai, profile, userId, now, zone);
      const { day } = reviewDay(now, zone);
      let row = await store.opener(userId, day);
      let removed: string[] = [];
      if (!row) {
        const { c, last, newest, taught } = await gather(profile, userId, now, zone);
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
      if (!(await profiles.get(userId))) return { dot: false, opener: null, notice: false, note: null };
      const row = await store.opener(userId, reviewDay(now, zone).day);
      const opener = !row ? 'new' : row.answered ? null : 'waiting';
      const notice = notices ? (await notices.current(userId).catch(() => null)) !== null : false;
      if (!noteOn) return { dot: opener !== null || notice, opener, notice, note: null };
      // The dot is on when a message waits that the learner has not seen, or a level message waits. It never waits
      // for the job: it starts it and says `making`.
      if (!row) void startJob(profiles, userId, now, zone).catch(() => {});
      const note = !row ? 'making' : row.read ? 'read' : 'ready';
      return { dot: note === 'ready' || notice, opener, notice, note };
    },

    // The job's body (src/kai/note-jobs.ts): makes and saves today's message when there is none.
    makeToday,
    // Every job this process started has ended (tests; nothing to wait for with the real queue).
    idle: () => ownJobs.idle(),
    // The Kai tab was opened: counted, and today's message is read.
    async tabOpened(userId: string, now: Date, zone?: string) {
      await count(userId, 'tab_opened', {}, now);
      if (!noteOn) return;
      const read = await store.markRead(userId, reviewDay(now, zone).day, now).catch(() => null);
      if (read) await count(userId, 'note_read', { kind: read.noteKind ?? read.kind }, now);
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
      // A note's own options stay its options after the first answer, as long as its line is the newest.
      const note = opener?.kind === 'note' && !opts.asked && !opts.cardId ? opener : null;
      const about = opts.cardId && !opts.asked ? await deps.cards.get(userId, opts.cardId).catch(() => null) : null;
      const many = opts.manyWords ? { manyWords: true } : {};
      // A sentence ask ends with the day: the next day's "hi" is a new talk, not an answer to it.
      const askToday = kaiLine?.sentenceCardId && reviewDay(kaiLine.createdAt, opts.zone).day === reviewDay(now, opts.zone).day ? kaiLine.sentenceCardId : null;

      // Part B: the kind of the tapped option (src/kai/options.ts), and the good stop (src/kai/stop.ts). The learner's
      // turns after today's note are counted on its row; a talk that left the note (a card's Kai button, Add a word,
      // Make a deck, a level message) is not counted any more that day.
      const band = noteBand(planCefr(profile));
      const kind = talkOn && tapped ? (offered?.kind ?? null) : null;
      const { day, end } = reviewDay(now, opts.zone);
      const todays = talkOn ? await store.opener(userId, day).catch(() => null) : null;
      const noteDay = todays?.kind === 'note' && todays.turns !== null && todays.messageIds.length > 0 ? todays : null;
      const left = !!opts.asked || !!opts.cardId || kaiLine?.source === 'card' || kaiLine?.source === 'notice';
      if (noteDay && left) await store.setTurns(userId, noteDay.id, null).catch(() => {});
      const counted = noteDay && !left ? noteDay : null;
      const turns = counted ? nextTurns(counted.turns ?? 0, kind === 'go_on') : 0;
      const closeOn = (context: EndContext) => !!counted && kind !== 'go_on' && closes(turns, context);
      const closing = () => ({ line: s.line(`tabClose${1 + (Number(day.replaceAll('-', '')) % 3)}`), choice: toChoice(s, GO_ON) });
      const stop: Stop = { band, closeOn, closing };
      // What the talk is about: the note whose line is the newest, else today's note while its talk goes on.
      const topic = note ?? counted;
      const ask = (word: { cardId: string; word: string }) => fixedTurn(chat, userId, text, now, [s.line('tabSentenceAsk', { word: word.word })], fillFor('ask', band).map((o) => toChoice(s, o)), null, { sentenceCardId: word.cardId });
      // A server answer that may be the closing: its lines, then the closing line and "Keep going" alone.
      const say = (lines: { text: string; translation: string }[], choices: Choice[], context: EndContext, extra: FixedExtra = {}) =>
        closeOn(context) ? fixedTurn(chat, userId, text, now, [...lines, closing().line], [closing().choice], null, extra.word ? { word: extra.word } : {}) : fixedTurn(chat, userId, text, now, lines, choices, null, extra);

      // "Quiz me" is a quiz in the chat, made and answered by the server with no model call; "Practice in Review"
      // goes to Review (the Kai chat review, proposal 3: "Quiz me" opened Review 17 of 17 times).
      const says = (...keys: string[]) => keys.some((k) => [s.choice(k).text, s.choice(k).translation ?? '', ENGLISH_SCRIPT[k] ?? ''].some((t) => same(said, t) || same(text, t)));
      let result: TurnResult | null = null;
      const own = !opts.asked && !about; // not an answer to a question the app showed itself
      // The note's checked example, also for "Show me an example" under a sentence ask with the note's word.
      const example = topic?.extras?.example && (!askToday || askToday === topic.cardId) ? topic.extras.example : null;
      if (own && kaiLine?.quizCardId && tapped) result = await quizAnswer(chat, s, userId, kaiLine.quizCardId, text, said, now, offered?.kind === 'gap_word', stop);
      // "Show me an example" under a note: the sentence the fact check already read, with no model call.
      else if (own && example && tapped && (kind === 'example' || says('noteExample'))) result = await say(keepSentences([{ ...example, example: example.text }], {}), afterExample(s, planCefr(profile), topic?.word ?? ''), 'example', askToday ? { sentenceCardId: askToday } : {});
      else if (own && kind === 'gap') result = (await gapTurn(chat, s, userId, text, now, topic?.cardId ?? null, end, day)) ?? (await chatQuiz(chat, s, userId, text, now, opts.zone));
      else if (own && (kind === 'quiz' || says('tabQuiz', 'tabQuizAgain'))) result = await chatQuiz(chat, s, userId, text, now, opts.zone, topic?.word && same(said, s.choice('noteQuiz', { word: topic.word }).text) ? topic.cardId : null);
      else if (own && (says('tabPracticeNow') || same(text, 'Practice in Review'))) result = await fixedTurn(chat, userId, text, now, [s.line('tabGoPractice')], [], 'review');
      // "+ Add {word}": the card of the new word the note taught, with the add button.
      else if (own && kind === 'add' && topic?.extras?.second) result = await say([s.line('tabAddWord', { word: topic.extras.second.word })], fillFor('talk', band).map((o) => toChoice(s, o)), 'talk', { word: topic.extras.second });
      // "Another word": a sentence ask with another of their words (one that can count first), a fixed line.
      else if (own && kind === 'another_word') {
        const words = (await store.words(userId, end, day)).filter((w) => w.cardId !== askToday && w.cardId !== topic?.cardId);
        const next = words.find((w) => w.due && !w.reviewedToday) ?? words[0];
        if (next) result = await ask(next);
      }
      // "Try again", and "Make a sentence with {word}" under a note: the sentence ask is set by the server.
      else if (own && kind === 'try_again' && askToday) {
        const card = await deps.cards.get(userId, askToday).catch(() => null);
        if (card) result = await ask({ cardId: card.id, word: card.word });
      } else if (own && kind === 'sentence' && topic?.cardId && topic.word && same(said, s.choice('tabWordSentence', { word: topic.word }).text)) result = await ask({ cardId: topic.cardId, word: topic.word });
      if (result) {
        /* the server answered */
      } else if (askToday && !tapped && own) result = await judge(chat, s, userId, askToday, text, now, opts.zone, many, stop);
      else {
        // Kai asked for a sentence today and this text is a tap, not the sentence: Kai knows it still waits for one.
        const waits = askToday && own && kind !== 'another_word' && kind !== 'skip' ? await deps.cards.get(userId, askToday).catch(() => null) : null;
        const asked = opts.asked ? s.line(opts.asked === 'add_word' ? 'tabAskWord' : 'tabAskDeck') : about ? { ...s.line('tabAboutWord', { word: about.word }), cardId: about.id } : undefined;
        const ends = closeOn('talk');
        result = await kaiTurn(chat, userId, text, now, {
          zone: opts.zone,
          tab: {
            context: { ...(answering ? { opener: { kind: answering.kind, tapped, ...(answering.noteKind ? { note: answering.noteKind } : {}), ...(answering.word ? { word: answering.word } : {}), ...(answering.answer ? { answer: answering.answer } : {}) } } : {}), ...(opts.asked ? { asked: opts.asked } : {}), ...many, ...(about ? { card: { word: about.word, translation: about.translation } } : {}), ...(waits ? { sentenceAsk: { word: waits.word } } : {}), ...(talkOn ? { talk: true } : {}), ...(ends ? { close: true } : {}), ...(kind === 'go_on' ? { goOn: true } : {}), ...(tapped && !same(said, text) ? { option: said } : {}) },
            ...(asked ? { asked } : {}),
            ending: ending(s, band),
            knownOption: knownOption(s),
            owned: (word) => store.owned(userId, word),
            addLine: (word) => s.line('tabAddWord', { word }),
            addWordsLine: (n) => s.line('tabAddWords', { count: n }),
            cardOf: (word) => store.cardOf(userId, word),
            ...(ends ? { close: closing() } : {}),
          },
        });
      }
      // Counted (no learner text, no Kai line): the tap, and the closing.
      if (result.ok && talkOn && tapped) await count(userId, 'option_tapped', { kind: kind ?? (offered ? 'model' : 'old') }, now);
      if (result.ok && counted) {
        const closed = result.choices?.length === 1 && result.choices[0]!.kind === 'go_on';
        await store.setTurns(userId, counted.id, closed ? GO_ON_TURNS : turns).catch(() => {});
        if (closed) await count(userId, 'chat_closed', { turns }, now);
        if (turns >= 1) result = { ...result, turn: turns };
      }
      if (result.ok && answering && (await store.answered(userId, answering.id, now).catch(() => false))) await count(userId, 'opener_answered', { kind: answering.kind, how: tapped ? 'tapped' : 'typed' }, now);
      return result;
    },
  };

  // A turn the server writes itself (no model): saved like any turn.
  type FixedExtra = { quizCardId?: string; sentenceCardId?: string; word?: { word: string; translation: string; example: string; exampleTranslation: string } };
  type Stop = { band: NoteBand; closeOn(context: EndContext): boolean; closing(): { line: { text: string; translation: string }; choice: Choice } };
  async function fixedTurn(chat: ChatDeps, userId: string, text: string, now: Date, lines: { text: string; translation: string }[], choices: Choice[], action: 'review' | null, extra: FixedExtra = {}): Promise<TurnResult> {
    if ((await chat.kai.userTurnsSince(userId, new Date(now.getTime() - DAY_MS))) >= MAX_TURNS_PER_DAY) return { ok: false, error: 'too_many_messages' };
    const options = choices.map((c) => c.text);
    const saved = await chat.kai.addTurn(userId, { user: text, kai: lines, options, choices, opening: false, notes: { add: [], drop: 0 }, word: extra.word ?? null, ...(extra.quizCardId ? { quizCardId: extra.quizCardId } : {}), ...(extra.sentenceCardId ? { sentenceCardId: extra.sentenceCardId } : {}) }, now);
    return { ok: true, ...saved, options, choices, action };
  }
  // "Quiz me": 3 meanings of one of the learner's words (due first), a different word each time. Null: too few words.
  // prefer: the word of today's note ("Quiz me on {word}").
  async function chatQuiz(chat: ChatDeps, s: Scripts, userId: string, text: string, now: Date, zone?: string, prefer?: string | null): Promise<TurnResult | null> {
    const { day, end } = reviewDay(now, zone);
    const words = await store.words(userId, end, day);
    const due = [...words.filter((w) => w.due), ...words.filter((w) => !w.due)];
    const wanted = prefer ? words.filter((w) => w.cardId === prefer) : [];
    const q = quizOf(words, wanted.length ? wanted : turnBy(due.slice(0, 8), now.toISOString()), now.toISOString());
    if (!q) return null;
    return fixedTurn(chat, userId, text, now, [s.line('tabQuizAsk', { word: q.word.word })], q.choices.map((c) => (talkOn ? { ...c, kind: 'answer' } : c)), null, { quizCardId: q.word.cardId });
  }
  // "Fill the gap" (A0, A1): the card's own example with a gap and 3 of the learner's words to tap. It is not a
  // review: nothing about the card changes. Null: the example does not have the word, or the learner has too few words.
  async function gapTurn(chat: ChatDeps, s: Scripts, userId: string, text: string, now: Date, cardId: string | null, end: Date, day: string): Promise<TurnResult | null> {
    const words = await store.words(userId, end, day);
    const pool = [...words.filter((w) => w.cardId === cardId), ...words.filter((w) => w.due && w.cardId !== cardId), ...words.filter((w) => !w.due && w.cardId !== cardId)];
    for (const w of pool.slice(0, 6)) {
      const sentence = plain(w.example);
      const at = sentence.toLowerCase().indexOf(w.word.toLowerCase());
      const others = [...new Set(words.filter((o) => o.cardId !== w.cardId && !same(o.word, w.word) && !sentence.toLowerCase().includes(o.word.toLowerCase())).map((o) => o.word))];
      if (at < 0 || others.length < 2) continue;
      const gap = `${sentence.slice(0, at)}${GAP}${sentence.slice(at + w.word.length)}`;
      const picks = turnBy(others, `${day}${w.cardId}`).slice(0, 2);
      const choices: Choice[] = turnBy([w.word, ...picks], `${now.toISOString()}${w.cardId}`).map((t) => ({ text: t, translation: null, action: null, kind: 'gap_word' }));
      return fixedTurn(chat, userId, text, now, [s.line('tabGapAsk'), { text: gap, translation: gap }], choices, null, { quizCardId: w.cardId });
    }
    return null;
  }
  // A tap on a meaning of the chat quiz (or on a word of the gap): right or not, the meaning, then "Another quiz"
  // and "Practice in Review", or the closing.
  async function quizAnswer(chat: ChatDeps, s: Scripts, userId: string, cardId: string, text: string, said: string, now: Date, gap = false, stop?: Stop): Promise<TurnResult | null> {
    const card = await deps.cards.get(userId, cardId);
    if (!card) return null;
    const line = s.line(same(said, gap ? card.word : card.translation) ? 'tabQuizRight' : 'tabQuizWrong', { word: card.word, meaning: card.translation });
    if (stop?.closeOn('talk')) return fixedTurn(chat, userId, text, now, [line, stop.closing().line], [stop.closing().choice], null);
    // After a gap: another gap, or a quiz. After a quiz: another quiz, or Practice.
    const next: Choice[] = talkOn && gap ? [{ ...s.choice('noteGap'), kind: 'gap' }, { ...s.choice('tabQuizAgain'), kind: 'quiz' }] : talkOn ? [{ ...s.choice('tabQuizAgain'), kind: 'quiz' }, { ...s.choice('tabPracticeNow'), kind: 'practice' }] : [s.choice('tabQuizAgain'), s.choice('tabPracticeNow')];
    return fixedTurn(chat, userId, text, now, [line], next, null);
  }

  // The learner's sentence with the word Kai asked for. A good one counts like a Got it: once a day, only for a word
  // of today's round (the same rule as Use it in Review). A bad one keeps asking.
  async function judge(chat: ChatDeps, s: Scripts, userId: string, cardId: string, text: string, now: Date, zone?: string, many: { manyWords?: boolean } = {}, stop?: Stop): Promise<TurnResult> {
    if ((await chat.kai.userTurnsSince(userId, new Date(now.getTime() - DAY_MS))) >= MAX_TURNS_PER_DAY) return { ok: false, error: 'too_many_messages' };
    const card = await deps.cards.get(userId, cardId);
    // No such card any more: a normal turn. A typed ask for an example ("another example") is not a try, nor is a
    // greeting, a thanks or a "later" (isSentenceTry): Kai answers it and keeps asking for the sentence.
    const notATry = card ? asksForExample(text, card.word) || !isSentenceTry(text, card.word) : false;
    const ends = !!stop?.closeOn('talk');
    if (!card || notATry) return kaiTurn(chat, userId, text, now, { tab: { context: { ...many, ...(card && notATry ? { sentenceAsk: { word: card.word } } : {}), ...(talkOn ? { talk: true } : {}), ...(ends ? { close: true } : {}) }, ...(ends && stop ? { close: stop.closing() } : {}), ending: ending(s, stop?.band), knownOption: knownOption(s), owned: (w) => store.owned(userId, w), addLine: (w) => s.line('tabAddWord', { word: w }), addWordsLine: (n) => s.line('tabAddWords', { count: n }), cardOf: (w) => store.cardOf(userId, w), ...(notATry ? { keepAsking: cardId } : {}) } });
    let verdict;
    let profileLanguages;
    try {
      profileLanguages = await deps.cards.languages(userId);
      const { learningLanguage, nativeLanguage } = profileLanguages;
      verdict = UseItSchema.parse(await deps.useItJudge.check({ word: card.word, translation: card.translation, sentence: text, learningLanguage, nativeLanguage, chat: 'target' }));
    } catch (error) {
      logAiFailure('kai-sentence', userId, error);
      return { ok: false, error: 'kai_unavailable' };
    }
    const translations = verdict.translations && verdict.translations.length === verdict.lines.length ? verdict.translations : null;
    // Build 23: a translation that lost the practiced word shows the line itself.
    const withSentences = translationsWithSentences(verdict.lines, verdict.lines.map((l, i) => plain(translations?.[i] || l)), verdict.examples ?? [], { words: [card.word] });
    const lines = withTaughtWords(verdict.lines.map((text, i) => ({ text, translation: withSentences[i]! })), [card.word]);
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
    const follow: Choice[] = verdict.good && verdict.followUp ? labelledChoices([{ text: verdict.followUp, translation: verdict.followUpTranslation ?? null, action: null }], { learning: profileLanguages.learningLanguage, own: profileLanguages.nativeLanguage, lines: [], words: [], untranslated: verdict.followUpTranslation === undefined, known: knownOption(s) }) : [];
    // Part B (design D13): after a fix "Try again", "Show me a better way to say it", "Another word", and the ask
    // stays; after a good one the judge's question, "Show me a better way" and "Another word". Or the closing.
    const closed = !!stop?.closeOn(verdict.good ? 'good' : 'fix');
    const said = closed ? [...lines, stop!.closing().line] : lines;
    const choices = closed
      ? [stop!.closing().choice]
      : talkOn
        ? endOptions(follow, verdict.good ? 'good' : 'fix', stop?.band ?? 'mid', textOf(s)).map((o) => (o.kind === 'model' ? follow[0]! : toChoice(s, o)))
        : verdict.good
          ? ending(s)(follow, lines.at(-1)!.text)
          : [s.choice('replyExample'), s.choice('replySkip')];
    const saved = await chat.kai.addTurn(userId, { user: text, kai: said, options: choices.map((c) => c.text), choices, opening: false, notes: { add: [], drop: 0 }, word: null, ...(verdict.good || closed ? {} : { sentenceCardId: card.id }) }, now);
    if (talkOn) await count(userId, 'sentence_judged', { good: verdict.good, counted }, now);
    return { ok: true, ...saved, options: choices.map((c) => c.text), choices, action: null, review: { cardId: card.id, word: card.word, good: verdict.good, counted, stage } };
  }
}
