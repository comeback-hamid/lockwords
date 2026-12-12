import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import type { AuthUser } from '../auth.js';
import type { NotificationStore } from '../db/notifications.js';
import type { LearnerPlanStore } from '../db/plan.js';
import { dayWords, language, nextDecks, withMore, wordPool } from '../notifications/words.js';
import { UnauthorizedSchema } from './me.js';

const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });

const NotificationWordSchema = z
  // day: "YYYY-MM-DD" on the learner's clock (the X-Time-Zone header). hard = swiped Hard; next = an unseen word of the deck
  // in use or the next deck. more (b20-practice-minutes, optional): up to 2 more words for a reminder that names a few
  // ("Do you know these words?"); no word is used twice in the 7 days, and older apps read the day's word as before.
  .object({ day: z.string(), cardId: z.string(), word: z.string(), translation: z.string(), kind: z.enum(['hard', 'next']), more: z.array(z.object({ cardId: z.string(), word: z.string() })).optional() })
  .openapi('NotificationWord');
const NotificationWordsSchema = z
  .object({ language: z.enum(['native', 'target']), words: z.array(NotificationWordSchema) }) // language: the language of the notification's own text, the same line as the app language
  .openapi('NotificationWords');

const getWords = createRoute({
  method: 'get',
  path: '/notifications/words',
  security: [{ bearer: [] }],
  responses: { 200: json(NotificationWordsSchema, 'The word of the daily notification for today and the next 6 days, one a day at most. The phone schedules them itself'), 401: json(UnauthorizedSchema, 'No valid login token') },
});

type Deps = { learnerPlan?: LearnerPlanStore; notifications?: NotificationStore; reviewNow?: () => Date };

// The daily "Do you remember this word?" notification (feedback item 121). The server only picks the words; it sends
// nothing (push is blocked for many learners) and keeps nothing.
export function notificationRoutes(deps: Deps) {
  const app = new OpenAPIHono<{ Variables: { user: AuthUser } }>();
  return app.openapi(getWords, async (c) => {
    if (!deps.learnerPlan || !deps.notifications) throw new Error('notification stores are not set');
    const now = deps.reviewNow ? deps.reviewNow() : new Date();
    const userId = c.get('user').id;
    const [learner, rows, hard] = await Promise.all([deps.learnerPlan.learner(userId), deps.learnerPlan.decks(userId), deps.notifications.hard(userId)]);
    const next = await deps.notifications.unseen(userId, nextDecks(rows));
    return c.json({ language: language(learner), words: withMore(dayWords({ hard, next, now, timeZone: c.req.header('X-Time-Zone') }), wordPool(hard, next)) }, 200);
  });
}
