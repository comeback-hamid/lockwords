import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import type { CardsStore, WidgetStore } from '../app.js';
import type { AuthUser } from '../auth.js';
import type { PlanJobs } from '../plan/jobs.js';
import { UnauthorizedSchema } from '../routes/me.js';
import { resetLooks } from '../widget/plan.js';
import { reviewDay } from './day.js';
import { leftOf, MORE_WORDS } from './round.js';
import { homeOut, isUuid, nextOut, roundOut, RoundSchema } from './shapes.js';
import type { SpareJobs } from './spare.js';
import { applySwipe, canSwipe, type Today } from './srs.js';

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
const AnswerSchema = z
  .object({ correct: z.boolean().optional(), stage: z.number().int() }) // correct: left out for a skipped check. stage: the word's stage after the answer
  .openapi('CheckAnswer');
const postAnswer = createRoute({
  method: 'post',
  path: '/checks/{id}/answer',
  security,
  request: { params: z.object({ id: z.string() }), body: { required: true, content: { 'application/json': { schema: z.object({ choice: z.number().int().min(0).nullable() }).openapi('CheckChoice') } } } }, // null = skipped
  responses: { 200: json(AnswerSchema, 'Right: up one stage. Wrong: the same as Hard. Skipped: nothing changes'), 400: json(error('bad_request', 'BadRequest'), 'No such option'), 404: json(error('not_found', 'NotFound'), 'No such check'), ...unauthorized },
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

type Deps = { cards?: CardsStore; widget?: WidgetStore; planJobs?: PlanJobs; spareJobs?: SpareJobs; reviewNow?: () => Date };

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
      const { choice } = c.req.valid('json');
      const s = store();
      const found = isUuid(id) && s.check ? await s.check(userId, id) : null;
      if (!found || !s.markChecked || !s.today || !s.saveSwipe) return c.json({ error: 'not_found' as const }, 404);
      const { check, card } = found;
      if (choice !== null && choice >= check.options.length) return c.json({ error: 'bad_request' as const }, 400);
      const now = clock();
      const { day, end } = reviewDay(now, c.req.header('X-Time-Zone'));
      // A practice check of a next round ("Continue"): a right answer changes nothing (a word moves once a day), a
      // wrong one is a Hard, a skip changes nothing and the word does not come back as a card.
      const kept_ = s.practiceState && s.practice ? await s.practiceState(userId, day) : null;
      const had = kept_?.practiced[card.id]?.[check.type];
      // Round 3: `later` = a practice check that waits in the open round (a Got it word, the fill of a short round).
      if (kept_ && had && had !== 'first' && had !== 'later') return c.json({ ...(choice === null ? {} : { correct: choice === check.answer }), stage: card.stage }, 200); // done before: a second send changes nothing
      if (had === 'later' || (kept_?.next && leftOf(kept_.next, kept_.practiced, new Set()).some((i) => i.checkId === check.id))) {
        const result = choice === null ? ('skip' as const) : choice === check.answer ? ('right' as const) : ('wrong' as const);
        const before = { stage: card.stage, known: card.known, hard: card.hard, dueAt: card.dueAt };
        const hard = applySwipe(card, 'hard', now);
        const after = { stage: hard.stage, known: hard.known, hard: hard.hard, dueAt: hard.dueAt };
        const saved = await s.practice!(userId, day, { cardId: card.id, checkId: check.id, type: check.type, result }, now, result === 'wrong' ? { kind: 'check_wrong', day, at: now, before, after } : undefined);
        if (result === 'skip') return c.json({ stage: card.stage }, 200);
        if (saved && result === 'wrong') {
          const looks = deps.widget ? await deps.widget.get(userId) : null;
          if (looks) await deps.widget!.save(userId, resetLooks(looks, card.id, now));
        }
        return c.json({ correct: result === 'right', stage: saved && result === 'wrong' ? after.stage : card.stage }, 200);
      }
      // Answered or skipped: this word's check is done for today. If the word comes again today, it is a normal card.
      await s.markChecked(userId, day, card.id, now, { id: check.id, type: check.type });
      if (choice === null) return c.json({ stage: card.stage }, 200);
      const correct = choice === check.answer;
      // Only a word that is due moves. A word already swiped today (the first round's checks come right after their
      // card) keeps its level: a word moves once a day.
      const state = { stage: card.stage, known: card.known, hard: card.hard, dueAt: card.dueAt };
      const may = (t: Today) => card.stage !== 0 && canSwipe(card, t, end);
      const moved = applySwipe(card, correct ? 'got_it' : 'hard', now);
      const after = { stage: moved.stage, known: moved.known, hard: moved.hard, dueAt: moved.dueAt };
      // A new word, or one already swiped today (the first round's checks come right after their card), keeps its
      // level: a word moves once a day. Judged again inside the save, so two sends of one answer move it once.
      const saved = may(await s.today(userId, card.id, day)) && (await s.saveSwipe(userId, card.id, { kind: correct ? 'check_right' : 'check_wrong', day, at: now, before: state, after }, may));
      if (!saved) return c.json({ correct, stage: card.stage }, 200);
      // A wrong answer is a Hard: the word's widget looks start at 0.
      const kept = !correct && deps.widget ? await deps.widget.get(userId) : null;
      if (kept) await deps.widget!.save(userId, resetLooks(kept, card.id, now));
      keepPrepared(userId);
      return c.json({ correct, stage: after.stage }, 200);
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
