import { timingSafeEqual } from 'node:crypto';

import type { AccessRow } from './rule.js';
import type { AccessStore } from './store.js';

// paywall-v3: RevenueCat tells the server who has Pro; the phone's word is never taken. Two ways in, one reader:
// - the webhook (`POST /webhooks/revenuecat`) says "something changed for this learner",
// - the app asks for a fresh look right after a purchase or a restore (`POST /v1/access/refresh`).
// Both then read the learner from RevenueCat itself (`GET /v1/subscribers/{id}`) and keep the answer in `learner_access`.
// The app user id at RevenueCat is our user id. The entitlement is `pro`.
export const ENTITLEMENT = 'pro';
export const REVENUECAT_URL = 'https://api.revenuecat.com';
const TIMEOUT_MS = 8_000;
const FOR_EVER = new Date('2100-01-01T00:00:00Z'); // an entitlement with no end date

export type StoreAnswer = { proUntil: Date | null; trial: boolean; hadTrial: boolean };
export type StoreReader = (userId: string) => Promise<StoreAnswer>;

type Subscription = { period_type?: string | null };
type CustomerInfo = {
  subscriber?: {
    entitlements?: Record<string, { expires_date?: string | null; grace_period_expires_date?: string | null; product_identifier?: string } | undefined>;
    subscriptions?: Record<string, Subscription | undefined>;
  };
};

const date = (text: string | null | undefined) => {
  const at = text ? new Date(text) : null;
  return at && !Number.isNaN(at.getTime()) ? at : null;
};

// What one customer answer means. `hadTrial`: any subscription was ever bought. Apple gives one free week per learner
// and subscription group, so a learner who had any subscription has no free week left.
export function readCustomer(info: CustomerInfo): StoreAnswer {
  const pro = info.subscriber?.entitlements?.[ENTITLEMENT];
  const subscriptions = info.subscriber?.subscriptions ?? {};
  const hadTrial = Object.keys(subscriptions).length > 0;
  if (!pro) return { proUntil: null, trial: false, hadTrial };
  const ends = [date(pro.expires_date), date(pro.grace_period_expires_date)].filter((d): d is Date => d !== null);
  const proUntil = pro.expires_date === null ? FOR_EVER : ends.length ? new Date(Math.max(...ends.map((d) => d.getTime()))) : null;
  const trial = subscriptions[pro.product_identifier ?? '']?.period_type === 'trial';
  return { proUntil, trial, hadTrial };
}

// The key: a RevenueCat key that may read API v1 customers. It is never logged and never sent to the app.
export function createStoreReader(key: string, fetcher: typeof fetch = fetch): StoreReader {
  return async (userId) => {
    const res = await fetcher(`${REVENUECAT_URL}/v1/subscribers/${encodeURIComponent(userId)}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`revenuecat answered ${res.status}`);
    const info = (await res.json()) as CustomerInfo;
    if (!info?.subscriber) throw new Error('revenuecat answered without a customer');
    return readCustomer(info);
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
