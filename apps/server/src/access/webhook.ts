import { Hono } from 'hono';

import { learnersOf, secretMatches, syncLearner, type StoreReader } from './revenuecat.js';
import type { AccessStore } from './store.js';

// paywall-v3: RevenueCat calls this when a purchase changes (a trial started, renewed, cancelled, refunded, moved to
// another account). Not under /v1: it has no learner token, only the secret header set in RevenueCat's dashboard.
// The event's own claims are not used: every learner in it is read again from RevenueCat, so a repeated, late or
// out-of-order event does no harm. A failed read answers 500 and RevenueCat tries again (5 times in 80 minutes).
// Never logs the body.
const MAX_BODY = 256 * 1024;
export function revenuecatWebhook(deps: { access?: AccessStore; storeReader?: StoreReader; webhookSecret?: string; reviewNow?: () => Date }) {
  return new Hono().post('/', async (c) => {
    if (!secretMatches(c.req.header('Authorization'), deps.webhookSecret)) return c.json({ error: 'unauthorized' }, 401);
    if (!deps.access || !deps.storeReader) return c.json({ error: 'not_ready' }, 503);
    if (Number(c.req.header('Content-Length') ?? 0) > MAX_BODY) return c.json({ error: 'bad_request' }, 400);
    const body = (await c.req.json().catch(() => null)) as { event?: unknown } | null;
    if (!body?.event) return c.json({ error: 'bad_request' }, 400);
    const now = deps.reviewNow?.() ?? new Date();
    for (const id of learnersOf(body.event)) await syncLearner(id, { access: deps.access, read: deps.storeReader, now });
    return c.json({ ok: true }, 200);
  });
}
