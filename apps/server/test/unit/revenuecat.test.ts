import { expect, test, vi } from 'vitest';

import { createStoreReader, learnersOf, mayHaveRenewed, readSubscriptions, secretMatches } from '../../src/access/revenuecat.js';

// paywall-v3, server part: what RevenueCat's answer means (src/access/revenuecat.ts).
const ID = '0b7f6a3e-58c9-4e7c-9a55-3d3b0f4f2a11';
const NOW = new Date('2026-12-15T10:00:00Z');
const END = new Date('2026-12-22T10:00:00Z');
// One subscription as RevenueCat's API v2 gives it (only the fields we read, and a few around them).
const year = (over: Record<string, unknown> = {}, entitlement = 'pro') => ({
  object: 'subscription', id: 'sub1', status: 'trialing', gives_access: true, auto_renewal_status: 'will_renew', store: 'app_store', environment: 'sandbox',
  current_period_ends_at: END.getTime(), ends_at: END.getTime(), entitlements: { object: 'list', items: [{ lookup_key: entitlement, state: 'active' }], next_page: null }, ...over,
});

test('a trial: Pro until the trial ends, and the free week is used', () => {
  expect(readSubscriptions([year()], NOW)).toEqual({ proUntil: END, trial: true, hadTrial: true });
});
test('a paid year: Pro, not a trial, and no free week is left', () => {
  expect(readSubscriptions([year({ status: 'active' })], NOW)).toEqual({ proUntil: END, trial: false, hadTrial: true });
});
test('cancelled, but the paid time is not over: still Pro until then', () => {
  expect(readSubscriptions([year({ status: 'active', auto_renewal_status: 'will_not_renew' })], NOW).proUntil).toEqual(END);
});
test('over or refunded: free, and the free week stays used', () => {
  expect(readSubscriptions([year({ status: 'expired', gives_access: false })], NOW)).toEqual({ proUntil: null, trial: false, hadTrial: true });
});
test('renewed early: Pro until the end of the new time', () => {
  const later = new Date('2027-12-22T10:00:00Z');
  expect(readSubscriptions([year({ status: 'active', auto_renewal_status: 'has_already_renewed', ends_at: later.getTime() })], NOW).proUntil).toEqual(later);
});
test('a failed payment in its grace time: RevenueCat still gives access after the end, so Pro for one more day, then we look again', () => {
  const late = new Date('2026-12-23T10:00:00Z');
  expect(readSubscriptions([year({ status: 'in_grace_period' })], late).proUntil).toEqual(new Date('2026-12-24T10:00:00Z'));
});
test('two subscriptions: the one with access that ends last decides', () => {
  const paid = year({ status: 'active', current_period_ends_at: END.getTime() + 5000, ends_at: null });
  expect(readSubscriptions([year({ gives_access: false, status: 'expired' }), year(), paid], NOW)).toEqual({ proUntil: new Date(END.getTime() + 5000), trial: false, hadTrial: true });
});
test('a gift with no end: Pro with no end', () => {
  expect(readSubscriptions([year({ status: 'active', store: 'promotional', current_period_ends_at: null, ends_at: null })], NOW).proUntil!.getUTCFullYear()).toBe(2100);
});
test('nothing bought: free, with a free week to take', () => {
  expect(readSubscriptions([], NOW)).toEqual({ proUntil: null, trial: false, hadTrial: false });
});
test('another entitlement is not Pro', () => {
  expect(readSubscriptions([year({}, 'other')], NOW).proUntil).toBeNull();
});

const answer = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as never;
test('the reader asks RevenueCat for this learner with the key', async () => {
  const fetcher = vi.fn(async () => new Response(JSON.stringify({ object: 'list', items: [year()], next_page: null }), { status: 200 }));
  expect((await createStoreReader('key-1', 'proj1', fetcher as never)(ID)).trial).toBe(true);
  const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe(`https://api.revenuecat.com/v2/projects/proj1/customers/${ID}/subscriptions?limit=100`);
  expect((init.headers as Record<string, string>).Authorization).toBe('Bearer key-1');
});
test('RevenueCat does not know the learner (404): nothing was bought', async () => {
  expect(await createStoreReader('k', 'p', answer({ type: 'resource_missing' }, 404))(ID)).toEqual({ proUntil: null, trial: false, hadTrial: false });
});
test('a bad answer is an error, never "free": no right to read, down, or no list', async () => {
  for (const status of [401, 403, 429, 500]) await expect(createStoreReader('k', 'p', answer({}, status))(ID)).rejects.toThrow(String(status));
  await expect(createStoreReader('k', 'p', answer({}))(ID)).rejects.toThrow();
  await expect(createStoreReader('k', 'p', answer({ type: 'something_else' }, 404))(ID)).rejects.toThrow('404');
});

test('the learners of an event: the customer, aliases and both sides of a transfer, our ids only, each once', () => {
  const other = '7c1d1c52-4b0e-4b61-8f6e-0f9a0d7f1c22';
  expect(learnersOf({ app_user_id: ID, original_app_user_id: ID.toUpperCase(), aliases: [ID, '$RCAnonymousID:abc'] })).toEqual([ID]);
  expect(learnersOf({ type: 'TRANSFER', transferred_from: [ID], transferred_to: [other] })).toEqual([ID, other]);
  expect(learnersOf(null)).toEqual([]);
});

test('the secret must match exactly; no secret on the server lets nobody in', () => {
  expect(secretMatches('abc', 'abc')).toBe(true);
  expect(secretMatches('abd', 'abc')).toBe(false);
  expect(secretMatches('abcd', 'abc')).toBe(false);
  expect(secretMatches(undefined, 'abc')).toBe(false);
  expect(secretMatches('', undefined)).toBe(false);
  expect(secretMatches('undefined', undefined)).toBe(false);
});

test('a missed renewal is looked up again: after the end, every 10 minutes, not for a learner who left long ago', () => {
  const now = new Date('2026-12-22T11:00:00Z');
  const row = { testPlan: null, proUntil: new Date('2026-12-22T10:00:00Z'), trial: true, hadTrial: true, updatedAt: new Date('2026-12-15T10:00:00Z') };
  expect(mayHaveRenewed(row, now)).toBe(true);
  expect(mayHaveRenewed({ ...row, updatedAt: new Date('2026-12-22T10:55:00Z') }, now)).toBe(false);
  expect(mayHaveRenewed({ ...row, proUntil: new Date('2026-12-23T10:00:00Z') }, now)).toBe(false);
  expect(mayHaveRenewed({ ...row, proUntil: new Date('2026-09-01T10:00:00Z') }, now)).toBe(false);
  expect(mayHaveRenewed({ ...row, testPlan: 'free' }, now)).toBe(false);
  expect(mayHaveRenewed(null, now)).toBe(false);
});
