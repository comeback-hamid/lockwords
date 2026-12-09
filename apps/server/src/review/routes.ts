import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import type { CardsStore, WidgetStore } from '../app.js';
import type { AuthUser } from '../auth.js';
import type { UseItJudge } from '../llm/use-it.js';
import type { PlanJobs } from '../plan/jobs.js';
import { practiceOf } from '../plan/learner.js';
import { UnauthorizedSchema } from '../routes/me.js';
import { resetLooks } from '../widget/plan.js';
import { onReviewDay, reviewDay } from './day.js';
import { leftOf, MORE_WORDS, spelledRight } from './round.js';
import { homeOut, isUuid, nextOut, roundOut, RoundSchema } from './shapes.js';
import type { SpareJobs } from './spare.js';
import { applySwipe, canSwipe, isPlanted, stateOf, type Today } from './srs.js';

// V2 Review (docs/v2/contract.md 5): Review home, "Learn 5 more words", quick-check answers, the widget setup card.
// The round itself, the swipes, undo and the summary are in src/routes/review.ts.
const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });
const error = <T extends string>(code: T, name: string) => z.object({ error: z.literal(code) }).openapi(name);
const unauthorized = { 401: json(UnauthorizedSchema, 'No valid login token') };
const security = [{ bearer: [] }];

const HomeSchema = z
  .object({
    newCount: z.number().int(), // today's new words that are still to do
    dueCount: z.number().int(), // words due today that are still to do
    fromDeckTitle: z.string().optional(), // the deck today's first new word comes from; left out with no new word
    fromDeckTitleTranslation: z.string().optional(), // that deck's name in the learner's own language; left out when it has none
    canContinue: z.boolean(), // "Continue" has something (practice or new words). With both numbers 0, Review home shows "Continue" in place of "Start"
    widgetCardOpen: z.boolean(), // false once a widget was added (POST /v1/widget/added), after two closes (POST /v1/widget-card/close), or within 2 days of the first close
  })
  .openapi('ReviewHome');
const getHome = createRoute({ method: 'get', path: '/review/home', security, responses: { 200: json(HomeSchema, 'What waits in Review today'), ...unauthorized } });
const postMore = createRoute({
  method: 'post',
  path: '/review/more',
  security,
  request: { body: { required: true, content: { 'application/json': { schema: z.object({ count: z.literal(MORE_WORDS).default(MORE_WORDS) }).openapi('MoreWords') } } } },
  responses: { 200: json(RoundSchema, "Today's round with 5 more new words"), 400: json(error('bad_request', 'BadRequest'), 'The count must be 5'), ...unauthorized },
});
const postNext = createRoute({ method: 'post', path: '/review/next', security, responses: { 200: json(RoundSchema, 'The next round: practice of the round before, mixed with 5 new words. Asking again before it is finished gives the same round'), ...unauthorized } });
// feedback (V3 batch 3, Make a sentence): Kai's short verdict and, only when needed, the fixed sentence.
// tip (build 12): only for a real grammar problem: one short line that names the fix, the words in **bold**
// ("Use **were**, not **was**."). A fine sentence, or one with only a tiny slip, has no `fix` and no `tip`.
// Build 18 (item 111): two parts, shown apart. `verdict` = the feedback line (short praise, or a kind "Next time, …"
// for a poor sentence; it reads well alone). `tip` = its own small box, only when really needed.
const FeedbackSchema = z
  .object({
    good: z.boolean(),
    verdict: z.string().openapi({ description: 'The feedback line: short praise ("Great! 👍"), or a kind "Next time, …" line for a poor sentence. Always there; it reads well alone.' }),
    fix: z.string().nullable().openapi({ description: 'The whole sentence said right. Only with a tip; for app builds that do not show `tip`.' }),
    tip: z.string().nullable().optional().openapi({ description: 'The tip, for its own small box: one short line, only when really needed, the words to show bold between two stars. Null most of the time.' }),
  })
  .openapi('SentenceFeedback');
const AnswerSchema = z
  .object({ correct: z.boolean().optional(), stage: z.number().int(), feedback: FeedbackSchema.optional() }) // correct: left out for a skipped check. stage: the word's stage after the answer
  .openapi('CheckAnswer');
const postAnswer = createRoute({
  method: 'post',
  path: '/checks/{id}/answer',
  security,
  request: { params: z.object({ id: z.string() }), body: { required: true, content: { 'application/json': { schema: z.object({ choice: z.number().int().min(0).nullable(), text: z.string().trim().max(300).optional() }).openapi('CheckChoice') } } } }, // null = skipped. text (V3 batch 3): the answer of Spell it and Make a sentence (choice 0)
  responses: { 200: json(AnswerSchema, 'Right, for a planted word that is due: up one stage. Wrong: the same as Hard (the same stage, back tomorrow; two misses in a row: down one stage). Skipped: nothing changes'), 400: json(error('bad_request', 'BadRequest'), 'No such option, or no text for Spell it or Make a sentence'), 404: json(error('not_found', 'NotFound'), 'No such check'), 502: json(error('check_failed', 'CheckFailed'), 'Make a sentence: the AI call failed; nothing changed'), ...unauthorized },
});
const postCloseWidgetCard = createRoute({ method: 'post', path: '/widget-card/close', security, responses: { 204: { description: 'The widget setup card on Review home closes: for 2 days the first time, for good the second time' }, ...unauthorized } });
const WidgetAddedSchema = z.object({ kinds: z.array(z.enum(['lock', 'home'])).min(1) }).openapi('WidgetAdded'); // which widgets the phone has: lock screen, home screen
const postWidgetAdded = createRoute({
  method: 'post',
  path: '/widget/added',
  security,
  request: { body: { required: true, content: { 'application/json': { schema: WidgetAddedSchema } } } },
  responses: { 204: { description: 'Saved: the widget setup card on Review home stays closed' }, 400: json(error('bad_request', 'BadRequest'), 'kinds must list lock or home'), ...unauthorized },
});

type Deps = { cards?: CardsStore; widget?: WidgetStore; planJobs?: PlanJobs; spareJobs?: SpareJobs; useItJudge?: UseItJudge; reviewNow?: () => Date };

export function reviewPlanRoutes(deps: Deps) {
  const store = () => {
    if (!deps.cards) throw new Error('cards is not set');
    return deps.cards;
  };
  const clock = () => (deps.reviewNow ? deps.reviewNow() : new Date());
  // A new deck may have to start: the next two decks are kept prepared. No answer waits for it.
  const keepPrepared = (userId: string) => void deps.planJobs?.keepPrepared(userId).catch(() => {});
  const app = new OpenAPIHono<{ Variables: { user: AuthUser } }>({
    defaultHook: (result, c) => (result.success ? undefined : c.json({ error: 'bad_request' as const }, 400)),
  });
  return app
    .openapi(getHome, async (c) => {
      const userId = c.get('user').id;
      const now = clock();
      const s = store();
      const [d, widgetCardOpen] = await Promise.all([s.day ? s.day(userId, now, reviewDay(now, c.req.header('X-Time-Zone'))) : null, s.widgetCardOpen ? s.widgetCardOpen(userId, now) : true]);
      keepPrepared(userId);
      const home = d ? homeOut(d) : { newCount: 0, dueCount: 0, canContinue: false };
      const from = home.newCount > 0 ? d : null; // the deck of today's first new word; left out when none waits
      return c.json({ ...home, ...(from?.fromDeckTitle ? { fromDeckTitle: from.fromDeckTitle } : {}), ...(from?.fromDeckTitleTranslation ? { fromDeckTitleTranslation: from.fromDeckTitleTranslation } : {}), widgetCardOpen }, 200);
    })
    .openapi(postNext, async (c) => {
      const userId = c.get('user').id;
      const now = clock();
      const round = await nextOut(c, store(), userId, now, reviewDay(now, c.req.header('X-Time-Zone')));
      // New words started: the decks after them may need preparing. A spare word whose card was never made is tried again.
      keepPrepared(userId);
      void deps.spareJobs?.retry(userId).catch(() => {});
      return c.json(round, 200);
    })
    .openapi(postMore, async (c) => {
      const userId = c.get('user').id;
      const now = clock();
      const today = reviewDay(now, c.req.header('X-Time-Zone'));
      const s = store();
      // Five more only when a prepared new word is waiting; else today's number stays as it is.
      if (s.day && s.addNew && (await s.day(userId, now, today)).more) await s.addNew(userId, today.day, c.req.valid('json').count);
      keepPrepared(userId);
      return c.json(await roundOut(c, s, userId, now, today), 200);
    })
    .openapi(postAnswer, async (c) => {
      const userId = c.get('user').id;
      const { id } = c.req.valid('param');
      const { choice, text } = c.req.valid('json');
      const s = store();
      const found = isUuid(id) && s.check ? await s.check(userId, id) : null;
      if (!found || !s.markChecked || !s.today || !s.saveSwipe) return c.json({ error: 'not_found' as const }, 404);
      const { check, card } = found;
      // V3 batch 3: Spell it and Make a sentence are answered with text. Spell it: the same letters. Make a sentence:
      // Kai's short verdict (good = right; Kai encourages, so only an empty, wordless or unclear sentence is wrong).
      const typed = check.type === 'spell' || check.type === 'sentence';
      if (choice !== null && (typed ? !text : choice >= check.options.length)) return c.json({ error: 'bad_request' as const }, 400);
      let feedback: z.infer<typeof FeedbackSchema> | undefined;
      if (choice !== null && check.type === 'sentence') {
        const judge = deps.useItJudge?.short;
        if (!judge) return c.json({ error: 'check_failed' as const }, 502);
        try {
          // Build 18 (item 110): from B1 Kai's verdict and tip are in the learned language, whatever the chat language is.
          const { learningLanguage, nativeLanguage, chatLanguage, level, cefr } = await s.languages(userId);
          const v = await judge({ word: card.word, translation: card.translation, sentence: text!, learningLanguage, nativeLanguage, chat: practiceOf({ level, cefr, chatLanguage }) });
          feedback = { good: v.good, verdict: v.verdict, fix: v.fix ?? null, tip: v.tip ?? null };
        } catch {
          return c.json({ error: 'check_failed' as const }, 502);
        }
      }
      // The answer as an option: right = the check's answer, wrong = another number.
      const picked = choice === null || !typed ? choice : (check.type === 'spell' ? spelledRight(check.prompt, text!) : feedback!.good) ? check.answer : check.answer + 1;
      const extra = feedback ? { feedback } : {};
      const now = clock();
      const zone = c.req.header('X-Time-Zone');
      const { day, end } = reviewDay(now, zone);
      const missedToday = onReviewDay(card.lastMissAt, day, zone); // a second miss on the same review day does not count again
      // A practice check of a next round ("Continue"): a right answer changes nothing (a word moves once a day), a
      // wrong one is a Hard, a skip changes nothing and the word does not come back as a card.
      const kept_ = s.practiceState && s.practice ? await s.practiceState(userId, day) : null;
      const had = kept_?.practiced[card.id]?.[check.type];
      // Round 3: `later` = a practice check that waits in the open round (a Got it word, the fill of a short round).
      if (kept_ && had && had !== 'first' && had !== 'later') return c.json({ ...(picked === null ? {} : { correct: picked === check.answer }), ...extra, stage: card.stage }, 200); // done before: a second send changes nothing
      if (had === 'later' || (kept_?.next && leftOf(kept_.next, kept_.practiced, new Set()).some((i) => i.checkId === check.id))) {
        const result = picked === null ? ('skip' as const) : picked === check.answer ? ('right' as const) : ('wrong' as const);
        const before = stateOf(card);
        const after = stateOf(applySwipe(card, 'hard', now, { missedToday }));
        const saved = await s.practice!(userId, day, { cardId: card.id, checkId: check.id, type: check.type, result }, now, result === 'wrong' ? { kind: 'check_wrong', day, at: now, before, after } : undefined);
        if (result === 'skip') return c.json({ stage: card.stage }, 200);
        if (saved && result === 'wrong') {
          const looks = deps.widget ? await deps.widget.get(userId) : null;
          if (looks) await deps.widget!.save(userId, resetLooks(looks, card.id, now));
        }
        return c.json({ correct: result === 'right', ...extra, stage: saved && result === 'wrong' ? after.stage : card.stage }, 200);
      }
      // Answered or skipped: this word's check is done for today. If the word comes again today, it is a normal card.
      await s.markChecked(userId, day, card.id, now, { id: check.id, type: check.type });
      if (picked === null) return c.json({ stage: card.stage }, 200);
      const correct = picked === check.answer;
      // Only a word that is due moves. A word already swiped today (the first round's checks come right after their
      // card) keeps its level: a word moves once a day.
      const state = stateOf(card);
      const may = (t: Today) => isPlanted(card) && canSwipe(card, t, end);
      const after = stateOf(applySwipe(card, correct ? 'got_it' : 'hard', now, { missedToday }));
      // An unseen word, or one already swiped today (the first round's checks come right after their card), keeps its
      // level: a word moves once a day. Judged again inside the save, so two sends of one answer move it once.
      const saved = may(await s.today(userId, card.id, day)) && (await s.saveSwipe(userId, card.id, { kind: correct ? 'check_right' : 'check_wrong', day, at: now, before: state, after }, may));
      if (!saved) return c.json({ correct, ...extra, stage: card.stage }, 200);
      // A wrong answer is a Hard: the word's widget looks start at 0.
      const kept = !correct && deps.widget ? await deps.widget.get(userId) : null;
      if (kept) await deps.widget!.save(userId, resetLooks(kept, card.id, now));
      keepPrepared(userId);
      return c.json({ correct, ...extra, stage: after.stage }, 200);
    })
    .openapi(postCloseWidgetCard, async (c) => {
      await store().closeWidgetCard?.(c.get('user').id, clock());
      return c.body(null, 204);
    })
    .openapi(postWidgetAdded, async (c) => {
      await store().widgetAdded?.(c.get('user').id, clock());
      return c.body(null, 204);
    });
}
