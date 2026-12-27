import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import type { AuthUser } from '../auth.js';
import { reviewDay } from '../review/day.js';
import { UnauthorizedSchema } from '../routes/me.js';
import { accessOf, accessSettings, type AccessSettings } from './rule.js';
import { mayHaveRenewed, syncLearner, type StoreReader } from './revenuecat.js';
import type { AccessStore } from './store.js';

// free-limits (docs/product.md 9, openspec/changes/free-limits). The app sends its platform as a query or body
// value (not a header, so CORS stays as it is). Old apps never call these routes, so they are never limited.
const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });
const unauthorized = { 401: json(UnauthorizedSchema, 'No valid login token') };
const security = [{ bearer: [] }];
const BadRequest = z.object({ error: z.literal('bad_request') }).openapi('AccessBadRequest');

const AccessSchema = z
  .object({
    plan: z.enum(['free', 'trial', 'pro']),
    limited: z.boolean(), // true = the free limits apply to this learner on this platform now
    limits: z.object({ practiceMinutesPerDay: z.number().int().nullable(), widget: z.boolean() }), // null = no limit; widget false = locked (off for now)
    usedMinutesToday: z.number().int(), // the minutes of the practice sessions started today
    trialAvailable: z.boolean(),
  })
  .openapi('Access');
const PlatformQuery = z.object({ platform: z.string().max(20).optional() });
const SessionSchema = z
  .object({ minutes: z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(6)]), first: z.boolean(), platform: z.string().max(20).optional() })
  .openapi('PracticeSessionStart');
const SessionAnswerSchema = z
  .object({ allowed: z.boolean(), usedMinutes: z.number().int(), leftMinutes: z.number().int().nullable() }) // leftMinutes null = no limit
  .openapi('PracticeSessionAnswer');

const getAccess = createRoute({ method: 'get', path: '/access', security, request: { query: PlatformQuery }, responses: { 200: json(AccessSchema, "The learner's plan and limits"), ...unauthorized } });
const refreshAccess = createRoute({ method: 'post', path: '/access/refresh', security, request: { query: PlatformQuery }, responses: { 200: json(AccessSchema, 'The same, read again (after a purchase or a restore)'), ...unauthorized } });
const postSession = createRoute({
  method: 'post',
  path: '/review/practice-session',
  security,
  request: { body: { required: true, content: { 'application/json': { schema: SessionSchema } } } },
  responses: { 200: json(SessionAnswerSchema, 'Whether the session may start, and the minutes used and left today'), 400: json(BadRequest, 'Not 2, 3, 4 or 6 minutes'), ...unauthorized },
});

export function accessRoutes(deps: { access?: AccessStore; accessSettings?: AccessSettings; storeReader?: StoreReader; reviewNow?: () => Date }) {
  const app = new OpenAPIHono<{ Variables: { user: AuthUser } }>({
    defaultHook: (result, c) => (result.success ? undefined : c.json({ error: 'bad_request' as const }, 400)),
  });
  const settings = deps.accessSettings ?? accessSettings({});
  const clock = () => (deps.reviewNow ? deps.reviewNow() : new Date());
  const store = () => {
    if (!deps.access) throw new Error('access is not set');
    return deps.access;
  };
  // paywall-v3: a fresh look at RevenueCat. It never fails the request: the kept row answers, and the webhook comes too.
  const sync = async (userId: string, now: Date) => {
    if (deps.storeReader) await syncLearner(userId, { access: store(), read: deps.storeReader, now }).catch((e: Error) => console.warn(`[access] store read failed: ${e.message}`));
  };
  const read = async (userId: string, platform: string | undefined, zone: string | undefined, fresh = false) => {
    const now = clock();
    if (fresh || (deps.storeReader && mayHaveRenewed(await store().row(userId), now))) await sync(userId, now);
    const { day } = reviewDay(now, zone);
    const [row, used] = await Promise.all([store().row(userId), store().usedMinutes(userId, day)]);
    return { ...accessOf({ settings, row, platform, now }), usedMinutesToday: used };
  };
  return app
    .openapi(getAccess, async (c) => c.json(await read(c.get('user').id, c.req.valid('query').platform, c.req.header('X-Time-Zone')), 200))
    .openapi(refreshAccess, async (c) => c.json(await read(c.get('user').id, c.req.valid('query').platform, c.req.header('X-Time-Zone'), true), 200))
    .openapi(postSession, async (c) => {
      const userId = c.get('user').id;
      const { minutes, first, platform } = c.req.valid('json');
      const now = clock();
      const { day } = reviewDay(now, c.req.header('X-Time-Zone'));
      const { limited } = accessOf({ settings, row: await store().row(userId), platform, now });
      const out = await store().startSession(userId, day, { limited, freeMinutes: settings.freeMinutes, minutes, first });
      return c.json({ allowed: out.allowed, usedMinutes: out.used, leftMinutes: out.left }, 200);
    });
}
