import { expect, test, vi } from 'vitest';

import { createStoreReader, learnersOf, mayHaveRenewed, readCustomer, secretMatches } from '../../src/access/revenuecat.js';

// paywall-v3, server part: what RevenueCat's answer means (src/access/revenuecat.ts).
const ID = '0b7f6a3e-58c9-4e7c-9a55-3d3b0f4f2a11';
const trial = { subscriber: { entitlements: { pro: { expires_date: '2026-12-22T10:00:00Z', grace_period_expires_date: null, product_identifier: 'lockwords_pro_yearly' } }, subscriptions: { lockwords_pro_yearly: { period_type: 'trial' } } } };

test('a trial: Pro until the trial ends, and the free week is used', () => {
  expect(readCustomer(trial)).toEqual({ proUntil: new Date('2026-12-22T10:00:00Z'), trial: true, hadTrial: true });
});
test('a paid year: Pro, not a trial, and no free week is left', () => {
  const paid = structuredClone(trial);
  paid.subscriber.subscriptions.lockwords_pro_yearly.period_type = 'normal';
  expect(readCustomer(paid)).toMatchObject({ trial: false, hadTrial: true });
});
test('a failed payment in its grace time keeps Pro until the grace time ends', () => {
  const late = structuredClone(trial) as { subscriber: { entitlements: { pro: Record<string, unknown> } } };
  late.subscriber.entitlements.pro.grace_period_expires_date = '2026-12-25T10:00:00Z';
  expect(readCustomer(late).proUntil).toEqual(new Date('2026-12-25T10:00:00Z'));
});
test('nothing bought: free, with a free week to take', () => {
  expect(readCustomer({ subscriber: { entitlements: {}, subscriptions: {} } })).toEqual({ proUntil: null, trial: false, hadTrial: false });
});
test('another entitlement is not Pro', () => {
  expect(readCustomer({ subscriber: { entitlements: { other: { expires_date: null } }, subscriptions: {} } }).proUntil).toBeNull();
});

test('the reader asks RevenueCat for this learner with the key; a bad answer is an error, never "free"', async () => {
  const fetcher = vi.fn(async () => new Response(JSON.stringify(trial), { status: 200 }));
  expect((await createStoreReader('key-1', fetcher as never)(ID)).trial).toBe(true);
  const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe(`https://api.revenuecat.com/v1/subscribers/${ID}`);
  expect((init.headers as Record<string, string>).Authorization).toBe('Bearer key-1');
  await expect(createStoreReader('k', (async () => new Response('{}', { status: 500 })) as never)(ID)).rejects.toThrow('500');
  await expect(createStoreReader('k', (async () => new Response('{}', { status: 200 })) as never)(ID)).rejects.toThrow();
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
