import { logAiFailure } from '../log.js';
import type { WordInfoHeal } from '../review/word-info.js';
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import type { CardsStore, WidgetStore } from '../app.js';
import type { AccessStore } from '../access/store.js';
import type { AuthUser } from '../auth.js';
import { createCardTalk } from '../kai/card-talk.js';
import type { KaiStore } from '../kai/chat.js';
import type { KaiNotices } from '../kai/notice.js';
import { scriptReader } from '../kai/script.js';
import type { PlanJobs } from '../plan/jobs.js';
import { practiceOf } from '../plan/learner.js';
import { AskSchema, type WordAsker } from '../llm/ask-word.js';
import { askNew, asksForExample, EXAMPLE_WORD, namedExamples } from '../llm/examples.js';
import type { UseItJudge } from '../llm/use-it.js';
import { UseItSchema } from '../llm/use-it.js';
import { onReviewDay, reviewDay } from '../review/day.js';
import { cardOut, checkOut, isUuid, QuickCheckSchema, ReviewCardSchema, RoundItemSchema, roundOut, RoundSchema } from '../review/shapes.js';
import type { SpareJobs } from '../review/spare.js';
import { leftOf } from '../review/round.js';
import { applySwipe, canSwipe, isPlanted, stateOf, direction as swipeDirection } from '../review/srs.js';
import { goalSeconds, MAX_SECONDS } from '../review/practice-time.js';
import { streakDays, todayNumbers } from '../review/summary.js';
import { resetLooks } from '../widget/plan.js';
import { UnauthorizedSchema } from './me.js';
import { translationsWithSentences } from '../kai/example-line.js';
import { translationsKeeping } from '../kai/taught-word.js';
import type { VoiceJobs } from '../voice/jobs.js';

const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });
const error = <T extends string>(code: T, name: string) => z.object({ error: z.literal(code) }).openapi(name);
const BadRequest = error('bad_request', 'BadRequest');
const NotFound = error('not_found', 'NotFound');
const CheckFailed = error('check_failed', 'CheckFailed');
const NotDue = error('not_due', 'NotDue');
const NothingToUndo = error('nothing_to_undo', 'NothingToUndo');
const unauthorized = { 401: json(UnauthorizedSchema, 'No valid login token') };
const security = [{ bearer: [] }];
const idParam = z.object({ id: z.string() });

export { ReviewCardSchema };
const SwipeResultSchema = z
  .object({
    id: z.string(),
    stage: z.number().int(),
    planted: z.boolean().optional(), // item 107: the word is a plant now (a first Got it or Hard plants it as a seed, stage 0). false after Too easy on an unseen word
    known: z.boolean(), // true after Too easy: the word left its deck
    hard: z.boolean(),
    backInDays: z.number().int().nullable(),
    again: z.boolean(),
    // Too easy only: the spare word that took the place, as a new card at the end of the deck: a harder word than the
    // one that left (item 107). Its card is being made in the background; it comes into a later round when it is
    // ready. Left out when the deck has no spare word.
    replacement: z.object({ id: z.string(), deckId: z.string(), word: z.string(), planted: z.boolean().optional() }).optional(),
    // Round 3 (Got it only): a practice check of this word. The app puts it into the open round after at least 3
    // other items (at the end when fewer are left). Left out when the word has no check left today, and in the
    // learner's very first round. Older builds leave it out: the round's next read lists it at its end.
    practiceLater: RoundItemSchema.optional(),
  })
  .openapi('SwipeResult');
const UseItResultSchema = z
  .object({ good: z.boolean(), lines: z.array(z.string()), translations: z.array(z.string()).optional(), followUp: z.string().nullable(), movedUp: z.boolean(), stage: z.number().int() })
  .openapi('UseItResult');
const AskFailed = error('ask_failed', 'AskFailed');

const getReview = createRoute({ method: 'get', path: '/review', security, request: { query: z.object({ deckId: z.string().optional(), first: z.string().optional() }) }, responses: { 200: json(RoundSchema, "Today's round"), ...unauthorized } });
const getHardWords = createRoute({
  method: 'get',
  path: '/hard-words',
  security,
  responses: { 200: json(z.object({ words: z.array(z.object({ word: z.string(), translation: z.string() })) }).openapi('HardWords'), 'Words that go to the lock screen'), ...unauthorized },
});
const postSwipe = createRoute({
  method: 'post',
  path: '/cards/{id}/swipe',
  security,
  request: { params: idParam, body: { required: true, content: { 'application/json': { schema: z.object({ direction: z.enum(['got_it', 'hard', 'too_easy', 'easy', 'known']) }) } } } },
  responses: {
    200: json(SwipeResultSchema, 'The card after the swipe'),
    400: json(BadRequest, 'The request is not valid'),
    404: json(NotFound, 'No such card'),
    409: json(NotDue, "The card is not in today's round; nothing changed"),
    ...unauthorized,
  },
});
const postUndo = createRoute({
  method: 'post',
  path: '/review/undo',
  security,
  responses: { 200: json(z.object({ card: ReviewCardSchema, check: QuickCheckSchema.optional() }).openapi('Undone'), 'The card as it was before the swipe or the answer; `check` when a quick-check answer was taken back'), 409: json(NothingToUndo, 'No swipe to take back'), ...unauthorized },
});
const SummarySchema = z
  .object({
    day: z.string(), // today's review day, so the app can remember "streak card shown today"
    name: z.string().nullable(),
    streakDays: z.number().int(),
    // gotIt, hard, tooEasy: each word counts once, by its last swipe or answer today. easy and known are the V1 names of gotIt and tooEasy.
    // b20-practice-minutes (optional, so older apps read the summary as before): the learner's daily minimum, today's kept
    // practice seconds (0 when none), and whether today's goal was reached.
    goalMinutes: z.number().int().optional(),
    practiceSeconds: z.number().int().optional(),
    goalReached: z.boolean().optional(),
    sessionMinutes: z.number().int().optional(), // free-limits: the minutes of the practice sessions started today (with the access store)
    today: z.object({ words: z.number().int(), minutes: z.number().int(), gotIt: z.number().int(), hard: z.number().int(), tooEasy: z.number().int(), easy: z.number().int(), known: z.number().int(), stages: z.array(z.number().int()), planted: z.number().int().optional(), watered: z.number().int().optional(), grew: z.number().int().optional() }), // optional: an older server has none. planted: words first met today · watered: planted words reviewed today (build 12) · grew: words whose stage went up today (item 107)
  })
  .openapi('ReviewSummary');
const PracticeTimeSchema = z.object({ seconds: z.number().int().min(0).max(MAX_SECONDS) }).openapi('PracticeTime');
const PracticeDaySchema = z
  .object({ day: z.string(), seconds: z.number().int(), goalSeconds: z.number().int(), goalReached: z.boolean(), streakDays: z.number().int() })
  .openapi('PracticeDay');
// b20-practice-minutes: the phone sends today's total of active practice seconds. Kept as the larger number; a rise faster
// than real time (plus 60 s) is cut. The answer says whether today's goal is reached, and the streak.
const postPracticeTime = createRoute({
  method: 'post',
  path: '/review/practice-time',
  security,
  request: { body: { required: true, content: { 'application/json': { schema: PracticeTimeSchema } } } },
  responses: { 200: json(PracticeDaySchema, "Today's kept practice seconds, the goal and the streak"), 400: json(BadRequest, 'Not a whole number of seconds from 0 to 86400'), ...unauthorized },
});
const getSummary = createRoute({ method: 'get', path: '/review/summary', security, responses: { 200: json(SummarySchema, 'The streak and what was done today'), ...unauthorized } });
// The Got it label on a card says "BACK IN N DAYS" while the finger still moves, before the swipe is saved.
// The app reads the numbers here; it never works them out itself.
// By the card's stage now: 0 … 5. gotItBackInDays[0] is for an unseen word (it is planted and comes back tomorrow).
// plantedGotItBackInDays (item 107): the same for a planted word, so [0] is for a seed. easyBackInDays: the V1 name of gotItBackInDays.
const RulesSchema = z.object({ gotItBackInDays: z.array(z.number().int()), easyBackInDays: z.array(z.number().int()), plantedGotItBackInDays: z.array(z.number().int()).optional() }).openapi('ReviewRules');
const getRules = createRoute({ method: 'get', path: '/review/rules', security, responses: { 200: json(RulesSchema, 'Days until a Got it card comes back, by stage'), ...unauthorized } });
const postUseIt = createRoute({
  method: 'post',
  path: '/cards/{id}/use-it',
  security,
  request: { params: idParam, body: { required: true, content: { 'application/json': { schema: z.object({ sentence: z.string().trim().min(1).max(300) }) } } } },
  responses: {
    200: json(UseItResultSchema, "Kai's feedback"),
    400: json(BadRequest, 'The request is not valid'),
    404: json(NotFound, 'No such card'),
    502: json(CheckFailed, 'The AI call failed; nothing changed'),
    ...unauthorized,
  },
});

const NotKnown = error('not_known', 'NotKnown');
const postRestore = createRoute({
  method: 'post',
  path: '/cards/{id}/restore',
  security,
  request: { params: idParam },
  responses: {
    200: json(z.object({ id: z.string(), stage: z.number().int(), planted: z.boolean().optional(), known: z.literal(false) }).openapi('Restored'), 'The word is back in the word list'),
    404: json(NotFound, 'No such card'),
    409: json(NotKnown, 'The card is not marked "I know it"'),
    ...unauthorized,
  },
});
const postAsk = createRoute({
  method: 'post',
  path: '/cards/{id}/ask',
  security,
  request: {
    params: idParam,
    body: { required: true, content: { 'application/json': { schema: z.object({ question: z.string().trim().min(1).max(300), sentence: z.string().trim().max(300).optional() }) } } },
  },
  responses: {
    200: json(z.object({ lines: z.array(z.string()), translations: z.array(z.string()).optional() }).openapi('WordAnswer'), "Kai's answer about the word (with `translations`, one per line, when Kai speaks the learned language)"),
    400: json(BadRequest, 'The request is not valid'),
    404: json(NotFound, 'No such card'),
    502: json(AskFailed, 'The AI call failed'),
    ...unauthorized,
  },
});

type Deps = { voiceJobs?: Pick<VoiceJobs, 'start'>; wordInfo?: WordInfoHeal; kaiNotices?: Pick<KaiNotices, 'check'>; planJobs?: PlanJobs; spareJobs?: SpareJobs; cards?: CardsStore; widget?: WidgetStore; useItJudge?: UseItJudge; wordAsker?: WordAsker; reviewNow?: () => Date; access?: Pick<AccessStore, 'usedMinutes'> } & CardTalkDeps;
// Build 12 (95), Kai is one chat: a talk about a card joins the Kai thread (src/kai/card-talk.ts).
type CardTalkDeps = { kai?: Pick<KaiStore, 'addTalk'> } & Parameters<typeof scriptReader>[0];

export function reviewRoutes(deps: Deps) {
  const need = <K extends keyof Deps>(key: K) => {
    const dep = deps[key];
    if (!dep) throw new Error(`${key} is not set`);
    return dep as NonNullable<Deps[K]>;
  };
  const app = new OpenAPIHono<{ Variables: { user: AuthUser } }>({
    defaultHook: (result, c) => (result.success ? undefined : c.json({ error: 'bad_request' as const }, 400)),
  });
  const clock = () => (deps.reviewNow ? deps.reviewNow() : new Date());
  const keepTalk = createCardTalk({ kai: deps.kai, script: scriptReader(deps) });
  // The learner's two languages and the language Kai speaks in their chats (their own, unless they picked the learned one).
  const spokenBy = async (userId: string) => {
    // Build 18 (item 110): from B1 always the learned language (`practiceOf`), whatever the chat language is.
    const { learningLanguage, nativeLanguage, chatLanguage, level, cefr } = await need('cards').languages(userId);
    return { learningLanguage, nativeLanguage, chat: practiceOf({ level, cefr, chatLanguage }) };
  };
  // One translation per line, or none at all (the app shows a translation under its own line).
  // Round 2: the examples Kai must not give again for this card (its own example first, then every one given before),
  // and keeping the ones of a new answer. A failed read or save never costs the learner Kai's answer.
  const notAgain = async (card: { id: string; example: string }) => {
    const given = (await deps.cards?.examples?.(card.id).catch(() => [])) ?? [];
    return [...(card.example.trim() ? [card.example] : []), ...given];
  };
  const keepExamples = async (cardId: string, answer: { lines: string[]; examples?: string[] | null }) => {
    const examples = namedExamples(answer);
    if (examples.length) await deps.cards?.addExamples?.(cardId, examples).catch(() => {});
  };
  // Build 23 (Hamid, 2026-12-13): a translation that lost the card's word is replaced by its line, so the app shows
  // the original there (it shows one language at a time).
  const translated = (r: { lines: string[]; translations?: string[] | null; examples?: string[] | null }, word: string, asked = false) =>
    r.translations && r.translations.length === r.lines.length && r.translations.every((t) => t.trim() !== '') ? { translations: translationsKeeping(r.lines, translationsWithSentences(r.lines, r.translations, r.examples ?? [], { words: [word], asked }), [word]) } : {};
  return app
    .openapi(getReview, async (c) => {
      const now = clock();
      const userId = c.get('user').id;
      const today = reviewDay(now, c.req.header('X-Time-Zone'));
      const { deckId, first } = c.req.valid('query');
      if (deckId !== undefined && !isUuid(deckId)) return c.json({ items: [], canLearnMore: false, canContinue: false, newWordsDone: false, wordsMaking: false, cards: [] }, 200); // not a deck id: no such deck, an empty round
      // A deck may have run out of new words: the next one starts by itself, and the decks after it are prepared.
      // A spare word whose card was never made is tried again. The round waits for neither.
      void deps.planJobs?.keepPrepared(userId).catch(() => {});
      void deps.planJobs?.openDeck(userId).catch(() => {}); // a round starts: pictures that failed are drawn again (src/plan/pictures.ts)
      void deps.spareJobs?.retry(userId).catch(() => {});
      void deps.wordInfo?.(userId).catch(() => {}); // cards with no word info line get theirs (src/review/word-info.ts)
      void deps.voiceJobs?.start({ refresh: userId }).catch(() => {}); // sounds by another voice than the language's are said again (src/voice/voices.ts)
      return c.json(await roundOut(c, need('cards'), userId, now, today, { deckId, first }), 200);
    })
    .openapi(getHardWords, async (c) => c.json({ words: await need('cards').hardWords(c.get('user').id) }, 200))
    .openapi(postSwipe, async (c) => {
      const userId = c.get('user').id;
      const { id } = c.req.valid('param');
      const direction = swipeDirection(c.req.valid('json').direction); // the V1 names easy and known are taken too
      const store = need('cards');
      const card = isUuid(id) ? await store.get(userId, id) : null;
      if (!card) return c.json({ error: 'not_found' as const }, 404);
      const now = clock();
      const zone = c.req.header('X-Time-Zone');
      const { day, end } = reviewDay(now, zone);
      // A second miss on the same review day does not count again (srs.ts).
      const { backInDays, ...next } = applySwipe(card, direction, now, { missedToday: onReviewDay(card.lastMissAt, day, zone) });
      const planted = isPlanted(next);
      // A store with no history (some tests) cannot tell what happened today: it saves the swipe as it comes.
      // A word swiped Hard again starts its widget looks at 0.
      const afterHard = async () => {
        const kept = direction === 'hard' && deps.widget ? await deps.widget.get(userId) : null;
        if (kept) await deps.widget!.save(userId, resetLooks(kept, id, now));
      };
      if (!store.today || !store.saveSwipe) {
        await store.save(id, next);
        await afterHard();
        return c.json({ id, stage: next.stage, planted, known: next.known, hard: next.hard, backInDays, again: false }, 200);
      }
      const before = stateOf(card);
      // Round 5 (part D): a word card shown again in the open next round is practice. Hard is a Hard; Got it and Too
      // easy change nothing (the word was judged today already). Never 409 while it waits in the round.
      const kept = store.practiceState && store.practice ? await store.practiceState(userId, day) : null;
      if (kept?.next && leftOf(kept.next, kept.practiced, new Set()).some((i) => i.again && i.cardId === id)) {
        const hard = direction === 'hard';
        const saved = await store.practice!(userId, day, { cardId: id, checkId: id, type: 'card', result: hard ? 'wrong' : 'right' }, now, hard ? { kind: 'hard', day, at: now, before, after: next } : undefined);
        if (!(saved && hard)) return c.json({ id, stage: card.stage, planted: isPlanted(card), known: card.known, hard: card.hard, backInDays: null, again: false }, 200);
        await afterHard();
        void deps.planJobs?.keepPrepared(userId).catch(() => {});
        return c.json({ id, stage: next.stage, planted, known: next.known, hard: next.hard, backInDays, again: false }, 200);
      }
      const today = await store.today(userId, id, day);
      if (!canSwipe(card, today, end, direction)) return c.json({ error: 'not_due' as const }, 409); // also: today's new words are used up
      // Judged again inside the save: a second send of the same swipe at the same moment is refused, not saved twice.
      if (!(await store.saveSwipe(userId, id, { kind: direction, day, at: now, before, after: next }, (t) => canSwipe(card, t, end, direction)))) return c.json({ error: 'not_due' as const }, 409);
      await afterHard();
      // Too easy: one of the deck's spare words takes the place. Its card is made in the background.
      const replacement = direction === 'too_easy' && store.takeSpare ? await store.takeSpare(userId, id) : null;
      if (replacement) void deps.spareJobs?.start(userId, replacement.id).catch(() => {});
      // V2 plan: a swipe can start or finish a deck, so the next two decks may need preparing. The swipe never waits for it.
      void deps.planJobs?.keepPrepared(userId).catch(() => {});
      // A swipe on a new (unseen) word: it is one of the last 20, and Kai may have something to say (src/kai/notice.ts).
      if (!isPlanted(card)) void deps.kaiNotices?.check(userId).catch(() => {});
      // Round 3 (part G): a word swiped Got it gets one practice check later in this round. V3 batch 0 (Hamid,
      // 2026-12-08): a word swiped Hard too, so it is practiced in this round and again in the next one.
      const later = (direction === 'got_it' || direction === 'hard') && store.practiceLater ? await store.practiceLater(userId, day, id).catch(() => null) : null;
      const practiceLater = later ? { kind: 'check' as const, check: checkOut(later.check, later.card), card: cardOut(c, later.card), practice: true as const } : undefined;
      return c.json({ id, stage: next.stage, planted, known: next.known, hard: next.hard, backInDays, again: false, ...(replacement ? { replacement } : {}), ...(practiceLater ? { practiceLater } : {}) }, 200); // `again` stays in the answer for older app builds: a card never comes back the same day now
    })
    .openapi(postUndo, async (c) => {
      const store = need('cards');
      const { day } = reviewDay(clock(), c.req.header('X-Time-Zone'));
      const card = store.undoLast ? await store.undoLast(c.get('user').id, day) : null;
      if (!card) return c.json({ error: 'nothing_to_undo' as const }, 409);
      const { check, ...rest } = card;
      return c.json({ card: cardOut(c, rest), ...(check ? { check: checkOut(check, card) } : {}) }, 200);
    })
    .openapi(getSummary, async (c) => {
      const store = need('cards');
      const { day } = reviewDay(clock(), c.req.header('X-Time-Zone'));
      const h = store.history ? await store.history(c.get('user').id, day) : { name: null, days: [], events: [] };
      const practice = h.practice ? { goalMinutes: h.practice.goalMinutes, practiceSeconds: h.practice.seconds, goalReached: h.practice.goalReached } : {};
      const sessions = deps.access ? { sessionMinutes: await deps.access.usedMinutes(c.get('user').id, day) } : {};
      return c.json({ day, name: h.name, streakDays: streakDays(h.days, day), ...practice, ...sessions, today: todayNumbers(h.events, h.early) }, 200);
    })
    .openapi(postPracticeTime, async (c) => {
      const store = need('cards');
      if (!store.practiceTime || !store.history) throw new Error('practice time needs a store with history');
      const userId = c.get('user').id;
      const now = clock();
      const { day } = reviewDay(now, c.req.header('X-Time-Zone'));
      const kept = await store.practiceTime(userId, day, c.req.valid('json').seconds, now);
      const h = await store.history(userId, day);
      return c.json({ day, seconds: kept.seconds, goalSeconds: goalSeconds(kept.goalMinutes), goalReached: kept.goalReached, streakDays: streakDays(h.days, day) }, 200);
    })
    .openapi(getRules, (c) => {
      const now = clock();
      const days = (plantedAt: Date | null) => [0, 1, 2, 3, 4, 5].map((stage) => applySwipe({ stage, known: false, hard: false, dueAt: null, plantedAt }, 'got_it', now).backInDays ?? 0);
      const gotItBackInDays = days(null);
      return c.json({ gotItBackInDays, easyBackInDays: gotItBackInDays, plantedGotItBackInDays: days(now) }, 200);
    })
    .openapi(postUseIt, async (c) => {
      const userId = c.get('user').id;
      const { id } = c.req.valid('param');
      const store = need('cards');
      const card = isUuid(id) ? await store.get(userId, id) : null;
      if (!card) return c.json({ error: 'not_found' as const }, 404);
      try {
        const languages = await spokenBy(userId);
        // An example in Kai's feedback is always new (round 2): never the card's own, never one given before.
        const avoid = await notAgain(card);
        const { sentence } = c.req.valid('json');
        // A typed ask for an example ("another example") is a request, not a try at a sentence: it is never judged.
        // Kai gives a new example, like the tap option, and the word stays where it is.
        const asker = deps.wordAsker;
        if (asker && asksForExample(sentence, card.word)) {
          const told = await askNew(async () => AskSchema.parse(await asker.ask({ word: card.word, translation: card.translation, question: sentence, ...languages, avoid })), avoid);
          await keepExamples(card.id, told);
          await keepTalk(userId, card, { user: sentence, lines: told.lines, ...translated(told, card.word, true) }, languages, clock());
          return c.json({ good: false, lines: told.lines, ...translated(told, card.word, true), followUp: null, movedUp: false, stage: card.stage }, 200);
        }
        const result = await askNew(async () => UseItSchema.parse(await need('useItJudge').check({ word: card.word, translation: card.translation, sentence, ...languages, avoid })), avoid);
        await keepExamples(card.id, result);
        await keepTalk(userId, card, { user: sentence, lines: result.lines, ...translated(result, card.word) }, languages, clock());
        const answer = { good: result.good, lines: result.lines, ...translated(result, card.word), followUp: result.good ? (result.followUp ?? null) : null };
        if (!result.good) return c.json({ ...answer, movedUp: false, stage: card.stage }, 200);
        // A good sentence counts like a Got it swipe.
        const now = clock();
        const next = applySwipe(card, 'got_it', now);
        const after = stateOf(next);
        // A store with no history (some tests): the old rule, a level for every good sentence under the top stage.
        if (!store.today || !store.saveSwipe) {
          const movedUp = card.stage < 5;
          if (movedUp) await store.save(id, after);
          return c.json({ ...answer, movedUp, stage: movedUp ? next.stage : card.stage }, 200);
        }
        // Once per card per day, only for a card of today's round, and only when Use it is offered for it.
        const { day, end } = reviewDay(now, c.req.header('X-Time-Zone'));
        const today = await store.today(userId, id, day);
        const may = (t: typeof today) => card.stage < 5 && !t.usedItToday && canSwipe(card, t, end);
        const movedUp = may(today) && (await store.saveSwipe(userId, id, { kind: 'use_it', day, at: now, before: stateOf(card), after }, may));
        return c.json({ ...answer, movedUp, stage: movedUp ? next.stage : card.stage }, 200);
      } catch (error) {
        logAiFailure('use-it', userId, error);
        return c.json({ error: 'check_failed' as const }, 502);
      }
    })
    .openapi(postRestore, async (c) => {
      const { id } = c.req.valid('param');
      const store = need('cards');
      const result = isUuid(id) && store.restore ? await store.restore(c.get('user').id, id, clock()) : 'not_found';
      if (result === 'not_found') return c.json({ error: 'not_found' as const }, 404);
      if (result === 'not_known') return c.json({ error: 'not_known' as const }, 409);
      return c.json({ ...result, known: false as const }, 200);
    })
    .openapi(postAsk, async (c) => {
      const userId = c.get('user').id;
      const { id } = c.req.valid('param');
      const store = need('cards');
      const card = isUuid(id) ? await store.get(userId, id) : null;
      if (!card) return c.json({ error: 'not_found' as const }, 404);
      try {
        const { question, sentence } = c.req.valid('json');
        const languages = await spokenBy(userId);
        const avoid = await notAgain(card);
        const result = await askNew(async () => AskSchema.parse(await need('wordAsker').ask({ word: card.word, translation: card.translation, question, sentence: sentence || undefined, ...languages, avoid })), avoid);
        await keepExamples(card.id, result);
        await keepTalk(userId, card, { user: question, lines: result.lines, ...translated(result, card.word, EXAMPLE_WORD.test(question)) }, languages, clock());
        return c.json({ lines: result.lines, ...translated(result, card.word, EXAMPLE_WORD.test(question)) }, 200);
      } catch (error) {
        logAiFailure('ask-word', userId, error);
        return c.json({ error: 'ask_failed' as const }, 502);
      }
    });
}
