import { logAiFailure } from '../log.js';
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import type { AuthUser } from '../auth.js';
import type { Learner } from '../plan/learner.js';
import { UnauthorizedSchema } from '../routes/me.js';
import { checkTurn, type OnboardingKai, type OnboardingReply } from './onboarding.js';

// POST /v1/kai/onboarding: one turn of the onboarding chat (docs/v2/contract.md 8).
const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });
const Line = z.object({ text: z.string(), translation: z.string().optional() }).openapi('KaiOnboardingLine');
const Request = z
  .object({ turns: z.array(z.object({ from: z.enum(['kai', 'user']), text: z.string().trim().min(1).max(300) })).max(16) })
  .openapi('KaiOnboardingRequest');
const Reply = z
  .object({
    done: z.boolean(),
    lines: z.array(Line),
    options: z.array(Line).optional(),
    answers: z.object({ occupation: z.string().optional(), goal: z.string().optional(), targetDate: z.string().optional(), targetNote: z.string().optional(), firstWords: z.string().optional() }),
  })
  .openapi('KaiOnboardingReply');

const postTurn = createRoute({
  method: 'post',
  path: '/kai/onboarding',
  security: [{ bearer: [] }],
  request: { body: { content: { 'application/json': { schema: Request } }, required: true } },
  responses: {
    200: json(Reply, "Kai's next question (lines, sometimes tap options), or done with the answers Kai read"),
    400: json(z.object({ error: z.literal('bad_request') }).openapi('BadRequest'), 'The turns are not valid'),
    401: json(UnauthorizedSchema, 'No valid login token'),
    409: json(z.object({ error: z.literal('no_profile') }).openapi('NoProfile'), 'Save the profile first'),
    502: json(z.object({ error: z.literal('kai_unavailable') }).openapi('KaiUnavailable'), 'The AI call failed; the app asks its own built-in question'),
  },
});

export type OnboardingKaiDeps = { onboardingKai?: OnboardingKai; onboardingLearner?: (userId: string) => Promise<Learner | null>; onboardingNow?: () => Date };
const TRIES = 2; // a wrong answer is asked for once more

export function kaiOnboardingRoutes(deps: OnboardingKaiDeps) {
  const app = new OpenAPIHono<{ Variables: { user: AuthUser } }>({
    defaultHook: (result, c) => (result.success ? undefined : c.json({ error: 'bad_request' as const }, 400)),
  });
  return app.openapi(postTurn, async (c) => {
    const { turns } = c.req.valid('json');
    const learner = deps.onboardingLearner ? await deps.onboardingLearner(c.get('user').id) : null;
    if (!learner) return c.json({ error: 'no_profile' as const }, 409);
    const input = { learner, turns, today: (deps.onboardingNow?.() ?? new Date()).toISOString().slice(0, 10) };
    for (let attempt = 1; attempt <= TRIES; attempt++) {
      try {
        if (!deps.onboardingKai) break;
        const reply: OnboardingReply = checkTurn(input, await deps.onboardingKai.next(input));
        return c.json(reply, 200);
      } catch (error) {
        logAiFailure('onboarding-kai', c.get('user').id, error);
        // try once more, then 502
      }
    }
    return c.json({ error: 'kai_unavailable' as const }, 502);
  });
}
