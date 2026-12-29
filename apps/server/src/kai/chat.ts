import { logAiFailure } from '../log.js';
import { z } from 'zod';

import type { DecksStore, PlanStore, ProfilesStore } from '../app.js';
import { addButtonLabel, fixAddButton } from './add-button.js';
import { keepSentences } from './example-line.js';
import { EXAMPLE_WORD } from '../llm/examples.js';
import { labelledChoices, learnedChoices, learnedLines, linesInLearned, type Languages } from './one-language.js';
import { withTaughtWords } from './taught-word.js';
import { KaiAnswerSchema, MAX_LINES, type KaiAnswer, type KaiChat, type KaiContext } from '../llm/kai-chat.js';
import { listedLanguage } from '../onboarding/languages.js';
import { inFull } from '../llm/make-deck.js';
import { reviewDay } from '../review/day.js';
import type { Profile } from '../onboarding/profile.js';
import type { AddWordResult } from '../decks/random-words.js';
import { wordInHistory, type KaiMessageWord, type KaiWord } from './abilities/words.js';
import type { PlanChanges } from './plan-change.js';
import { closeLines } from './stop.js';
import { afterChangeChoices, MENU, toCard, toChoices, type Choice, type PlanChangedCard, type PlanEvent } from './abilities/plan.js';
import { teachNow } from './abilities/teach.js';
import type { KaiMemory } from './memory.js';
import type { TeachWhat } from './teach.js';
import { deckNote, NO_DECK_FACTS, plannedDeck, readyEvent, withPlanSize, type ChatDeck, type DeckEvent, type DeckFacts, type DeckIdea } from './abilities/decks.js';
import { planCefr } from '../plan/template.js';

// One turn of the New words chat: check the limits, tell Kai what it knows, save what it said.

export type KaiMessage = { id: string; from: 'kai' | 'user'; text: string; translation: string | null; options: string[]; opening: boolean; createdAt: Date; word?: KaiMessageWord; decks?: ChatDeck[];
  choices?: Choice[]; // the options with their text in the learner's language; left out = `options` as they are
  planChange?: { id: string; state: 'working' | 'done' | 'failed'; told: boolean }; // this line started a plan change; told = Kai already said how it ended
  planChanged?: PlanChangedCard; // this line says a plan change ended: the "What changed" card
  opener?: { id: string; kind: string }; // round 5: the last line of Kai's daily opener in the Kai tab
  sentence?: { cardId: string; word: string }; // round 5: this line asks for a sentence with this word; the next typed text is judged
  words?: KaiMessageWord[]; // build 12 (93): several words under this line, a table with one "Add all" button
  source?: TalkSource; // build 12 (95): where the line was said when not in the Kai chat itself
  card?: { cardId: string; word: string; translation: string; stage: number }; // build 12 (95): the card this line is about (the word chip)
}; // word: a word card, decks: the deck cards under this line
// Build 12 (95), Kai is one chat: the places whose lines join the thread.
export type TalkSource = 'onboarding' | 'card' | 'notice';
// Lines said in another place, saved into the thread as they are (no model call). once: saved only when the learner has
// no line of this source yet (the onboarding chat). cardId: every line is about this card. opens: Kai's line that
// opens the talk. It is said once: left out when the thread's newest line is already about that card, or (with no
// card) when one of the thread's newest lines is this same line.
export type Talk = { source: TalkSource; lines: { from: 'kai' | 'user'; text: string; translation?: string | null }[]; once?: boolean; cardId?: string; opens?: { text: string; translation: string | null } };
export type KaiFacts = {
  name: string | null;
  translationOn: boolean | null; // null = the learner never chose
  words: KaiContext['words'];
  decks?: DeckFacts;
  memory?: Omit<KaiMemory, 'now'>; // build 12 (95): what Kai remembers (src/kai/memory.ts)
};
export type KaiTurnToSave = { user: string | null; kai: { text: string; translation: string }[]; options: string[]; opening: boolean; notes: { add: string[]; drop: number };
  word?: (KaiWord & { result?: AddWordResult }) | null; // a word card on Kai's last line (result: set up front for a word the learner has)
  // Round 5: Kai's fixed question ("Which word…?"), saved just before the learner's line. Build 12 (95): cardId = the
  // question is about this card (the Kai button on a card); source = it was said in another place (Kai's round message).
  asked?: { text: string; translation: string | null; cardId?: string; source?: TalkSource };
  words?: (KaiWord & { result?: AddWordResult })[]; // build 12 (93): several words on Kai's last line
  taught?: TeachWhat; // build 12 (94): Kai brought up a teaching moment in this turn; counted so it is not taught again soon
  sentenceCardId?: string; // round 5: Kai's last line asks for a sentence with this card's word
  quizCardId?: string; // Kai's last line is a quiz on this card's meaning ("Quiz me" in the Kai tab)
  decks?: { ideas: DeckIdea[]; cefr: string }; // saved as proposed decks and linked to Kai's last line
  picturesDeckId?: string; // this turn tells the learner that this deck's pictures are done (or failed); saved once per deck
  readyDeckId?: string; // this turn tells the learner that this deck is ready; saved once per deck (a second one saves nothing)
  choices?: Choice[]; // the options of Kai's last line, with translations
  planChange?: { request: string }; // this turn starts a plan change: the row is made and linked to Kai's last line
  planChangedId?: string; // this turn tells the learner how this plan change ended; saved once per change, on Kai's first line
};
export type KaiStore = {
  messages(userId: string, limit: number): Promise<KaiMessage[]>; // the newest `limit`, oldest first
  older?(userId: string, before: string, limit: number): Promise<KaiMessage[] | null>;
  byIds?(userId: string, ids: string[]): Promise<KaiMessage[]>; // these messages of the user, in chat order // the `limit` just before that message, oldest first; null = not a message of this user
  lastOpeningAt(userId: string): Promise<Date | null>;
  userTurnsSince(userId: string, since: Date): Promise<number>;
  notes(userId: string): Promise<string[]>; // oldest first
  notesAbout?(userId: string, text: string): Promise<NonNullable<KaiMemory['notesAbout']>>; // Kai chat step 1: old notes about a word the text names
  facts(userId: string, now: Date, zone?: string): Promise<KaiFacts>; // zone: the learner's time zone (X-Time-Zone), for practice by review day
  setTranslation(userId: string, on: boolean): Promise<boolean>; // false = no profile
  saidReady?(userId: string, deckId: string): Promise<boolean>; // Kai already told the learner this deck is ready
  saidPictures?(userId: string, deckId: string): Promise<boolean>; // Kai already told the learner this deck's pictures are done
  saidChanged?(userId: string, changeId: string): Promise<boolean>; // Kai already told the learner how this plan change ended
  menu?(userId: string): Promise<Choice[] | null>; // the four options of Kai's newest opening, as Kai wrote them
  // All of it or nothing. One turn at a time per user. An opening is not saved when another one was saved in the last 12 hours
  // (two requests at once): the answer then has no messages.
  addTurn(userId: string, turn: KaiTurnToSave, now: Date): Promise<{ userMessage: KaiMessage | null; messages: KaiMessage[] }>;
  // Build 12 (95): lines from another place join the thread. Gives the saved lines (none when `once` already has some).
  addTalk?(userId: string, talk: Talk, now: Date): Promise<KaiMessage[]>;
};

export const SHOWN_MESSAGES = 50;
export const HISTORY_FOR_KAI = 20;
export const MAX_NOTES = 50;
export const MAX_TURNS_PER_DAY = 200;
export const OPENING_GAP_MS = 12 * 60 * 60 * 1000;
export const KAI_LIMIT_MS = 20_000;
const DAY_MS = 24 * 60 * 60 * 1000;

// Which notes to add (new ones only, each once) and how many of the oldest to drop so at most 50 stay.
export function nextNotes(existing: readonly string[], incoming: readonly string[]): { add: string[]; drop: number } {
  const add: string[] = [];
  for (const n of incoming) if (!existing.includes(n) && !add.includes(n)) add.push(n);
  return { add, drop: Math.max(0, existing.length + add.length - MAX_NOTES) };
}

// The learner's own choice wins. With none: on for A0, A1 and A2, off from B1 (V2, docs/product.md 7.6; A2: Hamid, 2026-12-14).
// No CEFR yet: on for Brand new, Beginner and Some basics.
// Picked Intermediate or Advanced: the onboarding chat started off, so a lower word test does not turn it on later
// (Hamid, 2026-12-29). Kept their own language (`native`): the onboarding chat started on, so it stays on at every level
// and with every word test, until they change it (Hamid, 2026-12-29).
export function defaultTranslationOn(saved: boolean | null, cefr: string | null, level: Profile['level'], appLanguage?: Profile['appLanguage']): boolean {
  if (saved !== null) return saved;
  if (level === 'brand_new' || appLanguage === 'native') return true;
  if (level === 'intermediate' || level === 'advanced') return false;
  if (cefr) return /^A[012]/.test(cefr); // A0 to A2 (A2: Hamid, 2026-12-14)
  return level === 'beginner' || level === 'some_basics';
}

// The profile keeps a code ("es") for a listed language and the typed name for any other. Kai is told the name
// (Traditional Chinese in full: `inFull`).
export const kaiLanguageName = (saved: string) => inFull(listedLanguage(saved)?.name ?? saved);
const languageName = kaiLanguageName;

export type TurnResult =
  | { ok: true; userMessage: KaiMessage | null; messages: KaiMessage[]; options: string[]; choices: Choice[]; action: 'review' | null; review?: SentenceReview; turn?: number } // turn: this turn's number after the day's note (part B), for the app's events
  | { ok: false; error: 'no_profile' | 'too_many_messages' | 'kai_unavailable' | 'not_found' | 'deck_not_ready' | 'change_not_ready' };

// Round 5: a sentence the learner wrote in the Kai tab, judged. counted = it moved the word like a Got it.
export type SentenceReview = { cardId: string; word: string; good: boolean; counted: boolean; stage: number };
// Round 5 (src/kai/tab.ts): a turn in the Kai tab. What Kai is told, the question saved before the learner's line, the
// ending every answer gets, and the lookups for the word card and the sentence ask.
// How a tab answer ends: 'talk' (fill with "Tell me more", "Quiz me"), 'sentence' (Kai asks for a sentence: "Show me an
// example", "Skip this word"), 'moves' (the app leaves the chat for Review, or a plan change starts: nothing added).
// 'word' (a word card: "Use it in a sentence", "Quiz me").
export type EndingMode = 'talk' | 'sentence' | 'moves' | 'word';
export type TabTurn = {
  context: NonNullable<KaiContext['tab']>;
  asked?: { text: string; translation: string | null; cardId?: string; source?: TalkSource };
  addWordsLine?(count: number): { text: string; translation: string }; // build 12 (93): the line over a table of `count` words to add
  ending(choices: Choice[], lastLine: string, mode?: EndingMode): Choice[];
  owned(word: string): Promise<AddWordResult | null>;
  cardOf(word: string): Promise<{ cardId: string; word: string } | null>;
  addLine(word: string): { text: string; translation: string }; // the line that goes with a word card on a word the learner does not have yet
  knownOption?(text: string): string | null; // one of Kai's fixed options, in the learner's own language (else null)
  keepAsking?: string; // this card's sentence ask stays on Kai's last line (the learner asked for an example first)
  // Kai chat step 1, part B (src/kai/stop.ts): this answer closes the talk. Kai was told to end warmly; a last line
  // that still asks is replaced by `line`, the one option is `choice`, and no sentence ask is kept.
  close?: { line: { text: string; translation: string }; choice: Choice };
};

type Deps = { kai: KaiStore; profiles: ProfilesStore; kaiChat: KaiChat; decks?: DecksStore; plans?: PlanStore; planChanges?: PlanChanges };
// How Kai is told where a line of the one chat was said.
const PLACES = { onboarding: 'in your first chat, the onboarding', notice: 'your message after a round' } as const;
const placeOf = (m: KaiMessage) => (m.source === 'card' ? (m.card ? `on their card of "${m.card.word}"` : 'on a card') : m.source ? PLACES[m.source] : undefined);
const NOTHING: TurnResult = { ok: true, userMessage: null, messages: [], options: [], choices: [], action: null };

// The model's answer, checked. A wrong shape is asked for once more; a thrown call is not.
// Both tries share one limit of 20 seconds, so a turn never takes longer than that.
// 2026-12-14: an answer with no line in the learned language is a wrong shape too (it would show the learner's own
// language with the translation switch off). If the second try is the same, it is kept: an answer is never lost to this.
// One line too many is cut, not refused: a hello and three ways to start a sentence lost the whole answer (2026-12-15).
// More than that is a wrong answer, as before.
const oneTooMany = (a: unknown): unknown => {
  const lines = (a as { lines?: unknown } | null)?.lines;
  return Array.isArray(lines) && lines.length === MAX_LINES + 1 ? { ...(a as object), lines: lines.slice(0, MAX_LINES) } : a;
};

async function ask(kaiChat: KaiChat, ctx: KaiContext, languages: Languages): Promise<KaiAnswer | null> {
  const deadline = Date.now() + KAI_LIMIT_MS;
  let own: KaiAnswer | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const parsed = KaiAnswerSchema.safeParse(oneTooMany(await kaiChat.answer(ctx, deadline)));
    if (!parsed.success) continue;
    if (linesInLearned(parsed.data.lines, languages)) return parsed.data;
    own = parsed.data;
  }
  return own;
}

const MAX_ASK = 80; // a longer text is not a short ask for an example

// `input` is the learner's text, null for Kai's opening, or an event from the app that Kai speaks about.
// `said` (round 4): the text answers Kai's message (too easy / too hard); Kai is told what that message said.
export async function kaiTurn(deps: Deps, userId: string, input: string | null | DeckEvent | PlanEvent, now: Date, opts: { said?: string; tab?: TabTurn; zone?: string } = {}): Promise<TurnResult> {
  const profile = await deps.profiles.get(userId);
  if (!profile) return { ok: false, error: 'no_profile' };
  const opening = input === null;
  const anyEvent = typeof input === 'object' && input !== null ? input : null;
  const event = anyEvent && anyEvent.event !== 'plan_changed' ? anyEvent : null; // a deck event
  const text = typeof input === 'string' ? input : null;
  const ready = event ? await readyEvent(deps, userId, event.deckId, event.event) : null;
  if (ready === 'said') return NOTHING;
  if (typeof ready === 'string') return { ok: false, error: ready };
  // "The plan change ended": the change must be the caller's and over, and Kai speaks about it once.
  let changed: PlanChangedCard | null = null;
  let changedId: string | undefined;
  if (anyEvent?.event === 'plan_changed') {
    const change = z.uuid().safeParse(anyEvent.changeId).success ? await deps.planChanges?.get(userId, anyEvent.changeId) : null;
    if (!change) return { ok: false, error: 'not_found' };
    if (change.state === 'working') return { ok: false, error: 'change_not_ready' };
    if (await deps.kai.saidChanged?.(userId, change.id)) return NOTHING;
    changed = toCard(change.state, change.summary);
    changedId = change.id;
  }

  if (opening) {
    // Kai says hello at most once in 12 hours, and never in the middle of a talk: a chat with any message in the last
    // 12 hours gets no hello (batch 0, 2026-12-08: "Hello Hamid! Today you practiced 10 words" came after a talk).
    const [last, newest] = await Promise.all([deps.kai.lastOpeningAt(userId), deps.kai.messages(userId, 1)]);
    const recent = (d: Date | null | undefined) => !!d && now.getTime() - d.getTime() < OPENING_GAP_MS;
    // The first chat (onboarding) is not a talk in this chat: after it Kai still says its first hello here.
    const talk = newest.at(-1)?.source === 'onboarding' ? null : newest.at(-1)?.createdAt;
    if (recent(last) || recent(talk)) return NOTHING;
  } else if (text !== null && (await deps.kai.userTurnsSince(userId, new Date(now.getTime() - DAY_MS))) >= MAX_TURNS_PER_DAY) {
    return { ok: false, error: 'too_many_messages' };
  }

  const [history, notes, facts, plan, planFacts, notesAbout] = await Promise.all([deps.kai.messages(userId, HISTORY_FOR_KAI), deps.kai.notes(userId), deps.kai.facts(userId, now, opts.zone), text !== null && deps.plans ? deps.plans.get(userId) : null, deps.planChanges?.facts(userId) ?? null, text && deps.kai.notesAbout ? deps.kai.notesAbout(userId, text).catch(() => []) : []]);
  const planDeck = text !== null && plan ? plannedDeck(text, plan.items) : null;
  // Round 4: Kai's round message that the text answers. It joins the thread once, just before the learner's line.
  const saidLine = opts.said && text !== null && !history.some((m) => m.from === 'kai' && m.text === opts.said) ? { text: opts.said, translation: null, source: 'notice' as const } : null;
  // Does a word card in the chat still wait to be added? The newest card decides.
  const lastCard = history.findLast((m) => m.word || m.words?.length);
  const addButton = { label: addButtonLabel(profile), canAdd: [...(lastCard?.word ? [lastCard.word] : []), ...(lastCard?.words ?? [])].some((w) => !w.added && !w.already) };
  const ctx: KaiContext = {
    addButton,
    name: facts.name,
    learningLanguage: languageName(profile.learningLanguage),
    nativeLanguage: languageName(profile.nativeLanguage),
    cefr: planCefr(profile), // b20-level-fit: Kai talks at the plan level, not the raw test level
    knownWords: profile.knownWords,
    goal: profile.goal,
    goalOther: profile.goalOther,
    interests: profile.interests,
    notes,
    history: [...history.map((m) => ({ from: m.from, text: wordInHistory(m.text, m.word, m.words) + deckNote(m.decks), day: reviewDay(m.createdAt).day, ...(placeOf(m) ? { place: placeOf(m)! } : {}) })), ...(saidLine ? [{ from: 'kai' as const, text: saidLine.text }] : [])],
    words: { ...facts.words, sample: facts.words.sample.slice(0, 10) },
    opening,
    firstVisit: opening && !history.some((m) => m.source !== 'onboarding'), // the first chat (onboarding) is not a visit
    ...(facts.memory ? { memory: { ...facts.memory, now: now.toISOString(), ...(notesAbout.length ? { notesAbout } : {}) } } : {}),
    userText: text,
    today: reviewDay(now).day,
    decks: facts.decks ?? NO_DECK_FACTS,
    ...(planDeck ? { planDeck } : {}),
    ...(ready ? { event: { deckReady: ready } } : {}),
    ...(changed ? { event: { planChanged: changed } } : {}),
    plan: planFacts,
    ...(opts.tab && text !== null ? { tab: opts.tab.context } : {}),
  };

  const languages: Languages = { learning: profile.learningLanguage, own: profile.nativeLanguage };
  let answer: KaiAnswer | null;
  try {
    answer = await ask(deps.kaiChat, ctx, languages);
  } catch (error) {
    logAiFailure('kai-chat', userId, error);
    answer = null;
  }
  if (!answer) return { ok: false, error: 'kai_unavailable' };

  const quiet = event !== null || changed !== null; // Kai speaks about something that happened: no deck ideas, no word card, no Review
  // Deck ideas never come with the hello, and never with "your deck is ready" or "I changed your plan".
  const ideas = opening || quiet ? undefined : withPlanSize(answer.decks, ctx.planDeck);
  // The options: the opening has its four, the end of a change its two, every other line what Kai gave.
  const given = opening ? toChoices(answer.options, answer.optionTranslations, MENU) : changed?.state === 'done' ? afterChangeChoices(answer.options, answer.optionTranslations) : toChoices(answer.options, answer.optionTranslations);
  const tab = opts.tab && text !== null ? opts.tab : null;
  // A change starts only for a learner's own words, with a plan that has a deck to change, one at a time, and at most
  // MAX_PLAN_CHANGES_PER_DAY a day (each one is a strong model call and prepares decks again).
  const request = text !== null && planFacts && planFacts.canChange > 0 && !planFacts.working && !planFacts.limitReached ? answer.planChange : undefined;
  // Build 12 (93): several words go in one table, only for an app that can show it. Else one card: the first word.
  const cards = quiet || request ? null : answer.words;
  const many = tab?.context.manyWords && cards && cards.length >= 2 ? cards : null;
  const word = many ? undefined : (answer.word ?? answer.words?.[0]);
  // Round 5: a word the learner has is "in My words" from the start; a sentence ask names one of their words.
  const owned = tab && word && !quiet ? await tab.owned(word.word).catch(() => null) : null;
  const ownedMany = many ? await Promise.all(many.map((w) => tab!.owned(w.word).catch(() => null))) : [];
  const toAdd = ownedMany.filter((o) => !o).length;
  // A card on a word they do not have shows only "+ Add to my words", so its line asks that, not "here is your card" (Figma KT2).
  // A table with words to add asks "Add them all?".
  const answerLines =
    many && toAdd && tab?.addWordsLine ? [...answer.lines.slice(0, -1), tab.addWordsLine(toAdd)] : tab && word && !owned && !quiet && !request ? [...answer.lines.slice(0, -1), tab.addLine(word.word)] : answer.lines;
  const asksFor = tab && answer.sentence ? await tab.cardOf(answer.sentence).catch(() => null) : null;
  // Build 23: a line about a word card keeps the word in its translation, else it shows as the line itself.
  const taughtWords = [word?.word, ...(many ?? []).map((w) => w.word), tab?.context.card?.word, tab?.context.sentenceAsk?.word, asksFor?.word, tab?.context.opener?.word].filter((w): w is string => !!w);
  // 2026-12-14, one language per bubble: Kai's lines are in the learned language, and so are the options. An option
  // that is itself a sentence or word to say has no translation (src/kai/one-language.ts). The opening's four options
  // and the two after a plan change are fixed texts and stay as they are.
  // 2026-12-15: an example sentence, and an option that helps the learner write their own, is never translated
  // (src/kai/example-line.ts, one-language.ts); the add button is named as on their screen.
  const named = fixAddButton(learnedLines<KaiAnswer['lines'][number]>(answerLines.map((l) => ({ example: undefined, ...l })), languages), addButton.label, addButton.canAdd);
  const spoken = withTaughtWords(keepSentences(named, { words: quiet ? [] : [...taughtWords, ...(lastCard?.word ? [lastCard.word.word] : [])], asked: text !== null && text.length <= MAX_ASK && EXAMPLE_WORD.test(text) }), quiet ? [] : taughtWords);
  const marked = (kind: 'say' | 'tell') => answer.options.filter((_, i) => answer.optionKinds?.[i] === kind);
  const about = { ...languages, lines: spoken.map((l) => l.text), words: quiet ? [] : taughtWords, say: marked('say'), tell: marked('tell'), asksSentence: !!(asksFor || tab?.keepAsking || tab?.context.sentenceAsk) };
  const choices = opening || changed ? given : tab?.knownOption ? labelledChoices(given, { ...about, untranslated: !answer.optionTranslations, known: tab.knownOption }) : learnedChoices(given, about);
  const moves = !!request || (answer.action === 'review' && !quiet);
  // A table of words to add is the app's own question (its "Add all" button): no options are added to it.
  const closing = tab?.close && !moves ? tab.close : null;
  const lines = closing ? closeLines(spoken, closing.line) : spoken;
  const ended = closing ? [closing.choice] : tab ? tab.ending(choices, lines.at(-1)!.text, moves || (many && toAdd) ? 'moves' : asksFor || tab.keepAsking ? 'sentence' : word && !quiet && !request ? 'word' : 'talk') : choices;
  const asked = tab?.asked ?? saidLine ?? undefined;
  const taught = text !== null && answer.taught && teachNow(ctx).includes(answer.taught) ? answer.taught : undefined;
  const options = ended.map((c) => c.text);
  const saved = await deps.kai.addTurn(
    userId,
    {
      user: text, kai: lines, options, choices: ended, opening, notes: nextNotes(notes, answer.remember), word: quiet || request ? null : word && { ...word, ...(owned ? { result: owned } : {}) },
      ...(many ? { words: many.map((w, i) => ({ ...w, ...(ownedMany[i] ? { result: ownedMany[i]! } : {}) })) } : {}),
      ...(asked ? { asked } : {}),
      ...(taught ? { taught } : {}),
      ...((asksFor || tab?.keepAsking) && !closing ? { sentenceCardId: asksFor?.cardId ?? tab!.keepAsking! } : {}),
      ...(ideas && !request ? { decks: { ideas, cefr: profile.cefr ?? 'A1' } } : {}),
      ...(event ? (event.event === 'deck_pictures' ? { picturesDeckId: event.deckId } : { readyDeckId: event.deckId }) : {}),
      ...(request ? { planChange: { request } } : {}),
      ...(changedId ? { planChangedId: changedId } : {}),
    },
    now,
  );
  if ((opening || quiet) && saved.messages.length === 0) return NOTHING; // another request opened, or said it, first
  const started = saved.messages.find((m) => m.planChange)?.planChange?.id;
  if (started) await deps.planChanges?.start(started).catch(() => {});
  return { ok: true, ...saved, options, choices: ended, action: quiet || request ? null : answer.action };
}

// The newest 50 messages, or with `before` (a message id) the 50 just before that one. Null: `before` is not a message of this user.
// One more than a page is read, so the answer can say if older messages are left.
export async function readChat(deps: Pick<Deps, 'kai' | 'profiles'>, userId: string, now: Date, before?: string) {
  const [found, facts, profile, menu] = await Promise.all([
    before === undefined ? deps.kai.messages(userId, SHOWN_MESSAGES + 1) : (deps.kai.older?.(userId, before, SHOWN_MESSAGES + 1) ?? null),
    deps.kai.facts(userId, now),
    deps.profiles.get(userId),
    before === undefined ? (deps.kai.menu?.(userId) ?? null) : null,
  ]);
  if (!found) return null;
  const messages = found.slice(-SHOWN_MESSAGES);
  const last = messages.at(-1);
  return {
    messages,
    hasMore: found.length > SHOWN_MESSAGES,
    options: before === undefined && last?.from === 'kai' ? last.options : [], // the options belong to the newest line only
    choices: before === undefined && last?.from === 'kai' ? (last.choices ?? last.options.map((text) => ({ text, translation: null, action: null }))) : [],
    // What the chat offers when Kai's newest line has no options (Figma K1): as Kai last wrote them, or in English.
    menu: before === undefined ? (menu ?? MENU.map((text) => ({ text, translation: null, action: null }))) : [],
    translationOn: defaultTranslationOn(facts.translationOn, profile?.cefr ?? null, profile?.level ?? 'beginner', profile?.appLanguage),
    nativeLanguage: profile?.nativeLanguage ?? null, // the translation button shows its code ("EN")
  };
}
