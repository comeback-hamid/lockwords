import { timingSafeEqual } from 'node:crypto';

import type { AccessRow } from './rule.js';
import type { AccessStore } from './store.js';

// paywall-v3: RevenueCat tells the server who has Pro; the phone's word is never taken. Two ways in, one reader:
// - the webhook (`POST /webhooks/revenuecat`) says "something changed for this learner",
// - the app asks for a fresh look right after a purchase or a restore (`POST /v1/access/refresh`).
// Both then read the learner from RevenueCat itself (API v2, the customer's subscriptions) and keep the answer in `learner_access`.
// The app user id at RevenueCat is our user id. The entitlement is `pro`.
export const ENTITLEMENT = 'pro';
export const REVENUECAT_URL = 'https://api.revenuecat.com';
const TIMEOUT_MS = 8_000;
const FOR_EVER = new Date('2100-01-01T00:00:00Z'); // an entitlement with no end date

export type StoreAnswer = { proUntil: Date | null; trial: boolean; hadTrial: boolean };
export type StoreReader = (userId: string) => Promise<StoreAnswer>;

// One subscription of API v2 (https://www.revenuecat.com/docs/api-v2/subscription-data-model), the fields we read.
// Times are milliseconds. `gives_access` is RevenueCat's own yes or no, also in a grace time or after a refund.
type Subscription = {
  status?: string;
  gives_access?: boolean;
  current_period_ends_at?: number | null;
  ends_at?: number | null; // later than the period's end when it was renewed early
  entitlements?: { items?: { lookup_key?: string }[] };
};

// When Pro ends by this subscription. No end = a gift. Past its end and still with access = the grace time of a failed
// payment, which has no end date in the answer: one more day, and then the server looks again (`mayHaveRenewed`).
const DAY_MS = 86_400_000;
function endOf(s: Subscription, now: Date): Date {
  const ends = [s.current_period_ends_at, s.ends_at].filter((ms): ms is number => typeof ms === 'number');
  if (!ends.length) return FOR_EVER;
  const end = Math.max(...ends);
  return new Date(end > now.getTime() ? end : now.getTime() + DAY_MS);
}

// What a learner's subscriptions mean. `hadTrial`: any subscription was ever bought. Apple gives one free week per
// learner and subscription group, so a learner who had any subscription has no free week left.
export function readSubscriptions(all: Subscription[], now: Date): StoreAnswer {
  const giving = all
    .filter((s) => s.gives_access === true && s.entitlements?.items?.some((e) => e.lookup_key === ENTITLEMENT))
    .map((s) => ({ until: endOf(s, now), trial: s.status === 'trialing' }))
    .sort((a, b) => b.until.getTime() - a.until.getTime());
  return { proUntil: giving[0]?.until ?? null, trial: giving[0]?.trial ?? false, hadTrial: all.length > 0 };
}

// The key: a RevenueCat **API v2** secret key that may read customer information. It is never logged and never sent to
// the app. A 404 "resource_missing" = RevenueCat never saw this learner, so nothing was bought. Every other bad answer
// is an error, so a wrong key never takes Pro away from a learner who paid.
export function createStoreReader(key: string, projectId: string, fetcher: typeof fetch = fetch): StoreReader {
  return async (userId) => {
    const url = `${REVENUECAT_URL}/v2/projects/${encodeURIComponent(projectId)}/customers/${encodeURIComponent(userId)}/subscriptions?limit=100`;
    const res = await fetcher(url, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const body = (await res.json().catch(() => null)) as { items?: Subscription[]; type?: string } | null;
    if (res.status === 404 && body?.type === 'resource_missing') return readSubscriptions([], new Date());
    if (!res.ok) throw new Error(`revenuecat answered ${res.status}`);
    if (!Array.isArray(body?.items)) throw new Error('revenuecat answered without a list');
    return readSubscriptions(body.items, new Date());
  };
}

// Reads one learner from RevenueCat and keeps it. false = not a learner of ours (a deleted account, another server).
// A real purchase ends the tester flag `free` (`npm run access:set`): that flag wins over the store, and a tester who
// buys in the sandbox must become Pro like everybody else.
export async function syncLearner(userId: string, deps: { access: AccessStore; read: StoreReader; now: Date }): Promise<boolean> {
  if (!(await deps.access.isLearner(userId))) return false;
  const answer = await deps.read(userId);
  const before = await deps.access.row(userId);
  if (before || answer.proUntil || answer.hadTrial) await deps.access.setStoreAccess(userId, answer);
  if (before?.testPlan === 'free' && answer.proUntil && answer.proUntil > deps.now) await deps.access.setTestPlan(userId, null);
  return true;
}

// The paid time is over in our table, but maybe it was renewed and the webhook did not arrive: look once more. Not
// more than every 10 minutes, and not for a learner who left long ago.
const LOOK_AGAIN_MS = 10 * 60_000;
const LEFT_MS = 60 * 86_400_000;
export function mayHaveRenewed(row: AccessRow | null, now: Date): boolean {
  if (!row?.proUntil || row.testPlan) return false;
  const over = now.getTime() - row.proUntil.getTime();
  return over >= 0 && over < LEFT_MS && now.getTime() - (row.updatedAt?.getTime() ?? 0) >= LOOK_AGAIN_MS;
}

// The learners an event is about: the customer, their other ids, and both sides of a transfer (a restore on another
// account moves Pro there). Only ids that look like ours; RevenueCat's own "$RCAnonymousID:…" are left out.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_IDS = 20;
export function learnersOf(event: unknown): string[] {
  const e = (event ?? {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v : [v]);
  const ids = [e.app_user_id, e.original_app_user_id, e.aliases, e.transferred_from, e.transferred_to].flatMap(list);
  return [...new Set(ids.filter((id): id is string => typeof id === 'string' && UUID.test(id)).map((id) => id.toLowerCase()))].slice(0, MAX_IDS);
}

// The webhook's Authorization header must be exactly our secret. No secret set = nobody gets in.
export function secretMatches(header: string | undefined, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
