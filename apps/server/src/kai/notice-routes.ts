import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import type { AuthUser } from '../auth.js';
import { UnauthorizedSchema } from '../routes/me.js';
import type { KaiNotices } from './notice.js';

// Kai's notice: "these words are easy (or hard) for you" (docs/v2/round-2.md 7, docs/v2/contract.md 12).
const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });
const error = <T extends string>(code: T, name: string) => z.object({ error: z.literal(code) }).openapi(name);
const unauthorized = { 401: json(UnauthorizedSchema, 'No valid login token') };
const security = [{ bearer: [] }];
const idParam = z.object({ id: z.string() });
const NotFound = error('not_found', 'NotFound');

const LineSchema = z.object({ text: z.string(), translation: z.string().optional() }).openapi('KaiNoticeLine'); // translation: the line in the learner's own language; left out when it is the same
const NoticeSchema = z
  .object({
    id: z.string(),
    kind: z.enum(['easy', 'hard']),
    step: z.union([z.literal(1), z.literal(2)]), // 1: Kai asks, nothing changed. 2: Kai changed the plan and tells
    part: z.enum(['tell', 'ask', 'changed']).optional(), // round 4, flow 2 only: tell (step 1), ask (step 2, yes or no), changed (step 2, the card)
    lines: z.array(LineSchema),
    options: z.array(z.object({ key: z.enum(['yes', 'no', 'ok']), text: z.string(), translation: z.string().optional() })).optional(), // step 1 (flow 2: one `ok`); flow 2 step 2 `ask`: yes and no
    changed: z.array(z.string()).optional(), // step 2: the lines of the "What changed" card, in the learned language
    changedTranslations: z.array(z.string()).optional(), // the same lines in the learner's own language; left out when it is the same language
    planChanged: z.object({ state: z.enum(['done', 'failed']), added: z.array(z.string()), harder: z.number().int(), changed: z.number().int(), removed: z.array(z.string()) }).optional(), // step 2: the same shape as in the Kai chat
  })
  .openapi('KaiNotice');
const getNotice = createRoute({ method: 'get', path: '/kai/notice', security, request: { query: z.object({ flow: z.string().optional() }) }, responses: { 200: json(z.object({ notice: NoticeSchema.nullable() }).openapi('KaiNoticeNow'), 'What Kai has to say about the level of the new words; null = nothing'), ...unauthorized } });
const postAnswer = createRoute({
  method: 'post',
  path: '/kai/notice/{id}/answer',
  security,
  request: { params: idParam, body: { required: true, content: { 'application/json': { schema: z.object({ key: z.enum(['yes', 'no']) }).openapi('KaiNoticeAnswer') } } } },
  responses: {
    200: json(z.object({ lines: z.array(LineSchema) }).openapi('KaiNoticeReply'), "Kai's answer. The notice is then closed"),
    400: json(error('bad_request', 'BadRequest'), 'The key must be yes or no'),
    404: json(NotFound, 'No such notice'),
    409: json(error('notice_closed', 'NoticeClosed'), 'The notice was answered before, or it is not a question'),
    ...unauthorized,
  },
});
// Round 4, flow 2 (docs/v2/contract.md 12b): the buttons of the message chat.
const postReply = createRoute({
  method: 'post',
  path: '/kai/notice/{id}/reply',
  security,
  request: { params: idParam, body: { required: true, content: { 'application/json': { schema: z.object({ key: z.enum(['ok', 'yes', 'no']) }).openapi('KaiNoticeReplyKey') } } } },
  responses: {
    200: json(z.object({ lines: z.array(LineSchema), planChange: z.object({ id: z.string(), state: z.literal('working') }).optional() }).openapi('KaiNoticeReplied'), "Kai's answer. After a yes, the plan change that runs (poll GET /v1/kai/plan-changes/{id})"),
    400: json(error('bad_request', 'BadRequest'), 'The key must be ok, yes or no'),
    404: json(NotFound, 'No such notice'),
    409: json(error('notice_closed', 'NoticeClosed'), 'The notice was answered before, or the key does not belong to it'),
    ...unauthorized,
  },
});
const postSeen = createRoute({ method: 'post', path: '/kai/notice/{id}/seen', security, request: { params: idParam }, responses: { 204: { description: 'The learner saw what changed (step 2). The notice is then closed' }, 404: json(NotFound, 'No such notice'), ...unauthorized } });

export function kaiNoticeRoutes(deps: { kaiNotices?: KaiNotices }) {
  const isUuid = (id: string) => z.uuid().safeParse(id).success;
  const app = new OpenAPIHono<{ Variables: { user: AuthUser } }>({
    defaultHook: (result, c) => (result.success ? undefined : c.json({ error: 'bad_request' as const }, 400)),
  });
  return app
    .openapi(getNotice, async (c) => {
      // Anything that goes wrong here must never break Review or Decks: Kai then has nothing to say.
      const flow = c.req.valid('query').flow === '2' ? 2 : 1; // round 4: only an app that asks for it gets flow 2
      const notice = deps.kaiNotices ? await deps.kaiNotices.current(c.get('user').id, flow).catch(() => null) : null;
      return c.json({ notice }, 200);
    })
    .openapi(postAnswer, async (c) => {
      const { id } = c.req.valid('param');
      const result = deps.kaiNotices && isUuid(id) ? await deps.kaiNotices.answer(c.get('user').id, id, c.req.valid('json').key) : 'not_found';
      if (result === 'not_found') return c.json({ error: 'not_found' as const }, 404);
      if (result === 'closed') return c.json({ error: 'notice_closed' as const }, 409);
      return c.json(result, 200);
    })
    .openapi(postReply, async (c) => {
      const { id } = c.req.valid('param');
      const result = deps.kaiNotices && isUuid(id) ? await deps.kaiNotices.reply(c.get('user').id, id, c.req.valid('json').key) : 'not_found';
      if (result === 'not_found') return c.json({ error: 'not_found' as const }, 404);
      if (result === 'closed') return c.json({ error: 'notice_closed' as const }, 409);
      return c.json(result, 200);
    })
    .openapi(postSeen, async (c) => {
      const { id } = c.req.valid('param');
      if (!deps.kaiNotices || !isUuid(id) || !(await deps.kaiNotices.seen(c.get('user').id, id))) return c.json({ error: 'not_found' as const }, 404);
      return c.body(null, 204);
    });
}
