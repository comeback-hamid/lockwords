import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import type { ProfilesStore } from '../app.js';
import type { AuthUser } from '../auth.js';
import { MessageSchema, toMessage } from '../routes/kai-chat.js';
import { UnauthorizedSchema } from '../routes/me.js';
import type { KaiStore } from './chat.js';
import type { KaiNotices } from './notice.js';
import type { KaiTab } from './tab.js';
import { ALL_OPENER_KINDS } from './tab-store.js';

// Round 5, the Kai tab (docs/v2/round-5.md A, docs/v2/contract.md 13a, 13d, 13e): today's opener, the tab's dot, and
// the one event the app sends. Turns in the tab are POST /v1/kai/chat/turns with `tab: true` (src/routes/kai-chat.ts).
const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });
const unauthorized = { 401: json(UnauthorizedSchema, 'No valid login token') };
const security = [{ bearer: [] }];
const Kind = z.enum(ALL_OPENER_KINDS);

const OpenerSchema = z
  .object({
    opener: z
      .object({ id: z.string(), kind: Kind, day: z.string(), answered: z.boolean(), word: z.string().optional(), cardId: z.string().optional(), noteKind: z.string().optional(), asks: z.boolean().optional() }) // noteKind, asks: a word note (kind `note`)
      .nullable(), // null = the learner has no profile yet
    messages: z.array(MessageSchema), // the opener's lines, in chat order
    removed: z.array(z.string()), // chat lines that are gone: an earlier day's message that was never read
  })
  .openapi('KaiOpener');
const DotSchema = z
  .object({ dot: z.boolean(), opener: z.enum(['new', 'waiting']).nullable(), notice: z.boolean(), note: z.enum(['making', 'ready', 'read']).nullable().optional() }) // opener: new = not made yet today, waiting = not answered. note: making = being made, ready = made and not read (the dot), read
  .openapi('KaiDot');

const postOpener = createRoute({ method: 'post', path: '/kai/opener', security, responses: { 200: json(OpenerSchema, "Today's opener, made the first time the tab is opened that day. Safe to repeat"), ...unauthorized } });
const getDot = createRoute({ method: 'get', path: '/kai/dot', security, responses: { 200: json(DotSchema, 'Does the Kai tab show a dot, and why'), ...unauthorized } });
const postEvent = createRoute({
  method: 'post',
  path: '/kai/events',
  security,
  request: { body: { required: true, content: { 'application/json': { schema: z.object({ name: z.literal('tab_opened') }).openapi('KaiEvent') } } } },
  responses: { 204: { description: 'Counted' }, 400: json(z.object({ error: z.literal('bad_request') }).openapi('KaiEventBadRequest'), 'Only tab_opened is sent by the app'), ...unauthorized },
});

type Deps = { kaiTab?: KaiTab; kai?: KaiStore; profiles?: ProfilesStore; kaiNotices?: Pick<KaiNotices, 'current'>; kaiNow?: () => Date };

export function kaiTabRoutes(deps: Deps) {
  const need = <K extends keyof Deps>(key: K) => {
    const dep = deps[key];
    if (!dep) throw new Error(`${key} is not set`);
    return dep as NonNullable<Deps[K]>;
  };
  const now = () => (deps.kaiNow ? deps.kaiNow() : new Date());
  const app = new OpenAPIHono<{ Variables: { user: AuthUser } }>({
    defaultHook: (result, c) => (result.success ? undefined : c.json({ error: 'bad_request' as const }, 400)),
  });
  return app
    .openapi(postOpener, async (c) => {
      const out = await need('kaiTab').open(need('profiles'), need('kai'), c.get('user').id, now(), c.req.header('X-Time-Zone'));
      return c.json({ ...out, messages: out.messages.map(toMessage) }, 200);
    })
    .openapi(getDot, async (c) => c.json(await need('kaiTab').dot(need('profiles'), deps.kaiNotices, c.get('user').id, now(), c.req.header('X-Time-Zone')), 200))
    .openapi(postEvent, async (c) => {
      await need('kaiTab').tabOpened(c.get('user').id, now(), c.req.header('X-Time-Zone'));
      return c.body(null, 204);
    });
}
