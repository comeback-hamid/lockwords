import { expect, test } from 'vitest';

import { accessOf, accessSettings, planOf, sessionCheck, type AccessRow } from '../../src/access/rule.js';

// free-limits (Hamid, 2026-12-14; openspec/changes/free-limits): free = 4 practice minutes a day, counted by the
// sessions the learner starts; trial and Pro = everything. The widget stays free for now.
const now = new Date('2026-12-14T12:00:00Z');
const row = (r: Partial<AccessRow>): AccessRow => ({ testPlan: null, proUntil: null, trial: false, hadTrial: false, ...r });
const on = accessSettings({});
const test_ = accessSettings({ FREE_LIMITS: 'test' });
const live = accessSettings({ FREE_LIMITS: 'on' });

test('settings: off by default, 4 minutes, iOS only, no widget limit', () => {
  expect(on).toEqual({ mode: 'off', freeMinutes: 4, platforms: ['ios'], widgetLimit: false });
  expect(accessSettings({ FREE_LIMITS: 'on', FREE_PRACTICE_MINUTES: '6', FREE_LIMITS_PLATFORMS: 'ios, android', FREE_WIDGET_LIMIT: 'on' })).toEqual({ mode: 'on', freeMinutes: 6, platforms: ['ios', 'android'], widgetLimit: true });
  expect(accessSettings({ FREE_LIMITS: 'nonsense', FREE_PRACTICE_MINUTES: 'x' })).toMatchObject({ mode: 'off', freeMinutes: 4 });
});

test('the plan: test flag first, then the store entitlement, else free', () => {
  expect(planOf(null, now)).toBe('free');
  expect(planOf(row({ testPlan: 'pro' }), now)).toBe('pro');
  expect(planOf(row({ testPlan: 'free', proUntil: new Date('2027-01-01') }), now)).toBe('free');
  expect(planOf(row({ proUntil: new Date('2027-01-01') }), now)).toBe('pro');
  expect(planOf(row({ proUntil: new Date('2027-01-01'), trial: true }), now)).toBe('trial');
  expect(planOf(row({ proUntil: new Date('2026-12-01') }), now)).toBe('free'); // ended
});

test('off: nobody is limited', () => {
  const a = accessOf({ settings: on, row: row({ testPlan: 'free' }), platform: 'ios', now });
  expect(a).toEqual({ plan: 'free', limited: false, limits: { practiceMinutesPerDay: null, widget: true }, trialAvailable: true });
});

test('test mode: only learners flagged free, only on iOS', () => {
  expect(accessOf({ settings: test_, row: row({ testPlan: 'free' }), platform: 'ios', now })).toEqual({ plan: 'free', limited: true, limits: { practiceMinutesPerDay: 4, widget: true }, trialAvailable: true });
  expect(accessOf({ settings: test_, row: null, platform: 'ios', now }).limited).toBe(false);
  expect(accessOf({ settings: test_, row: row({ testPlan: 'free' }), platform: 'android', now }).limited).toBe(false);
  expect(accessOf({ settings: test_, row: row({ testPlan: 'free' }), platform: undefined, now }).limited).toBe(false); // an old app sends none
});

test('on: every free learner on iOS; trial and Pro never', () => {
  expect(accessOf({ settings: live, row: null, platform: 'ios', now }).limited).toBe(true);
  expect(accessOf({ settings: live, row: row({ proUntil: new Date('2027-01-01') }), platform: 'ios', now })).toMatchObject({ plan: 'pro', limited: false, limits: { practiceMinutesPerDay: null } });
  expect(accessOf({ settings: live, row: row({ proUntil: new Date('2027-01-01'), trial: true }), platform: 'ios', now })).toMatchObject({ plan: 'trial', limited: false });
  expect(accessOf({ settings: live, row: row({ testPlan: 'pro' }), platform: 'ios', now }).limited).toBe(false);
});

test('a new number and the widget limit come from settings', () => {
  const six = accessSettings({ FREE_LIMITS: 'on', FREE_PRACTICE_MINUTES: '6', FREE_WIDGET_LIMIT: 'on' });
  expect(accessOf({ settings: six, row: null, platform: 'ios', now }).limits).toEqual({ practiceMinutesPerDay: 6, widget: false });
});

test('trialAvailable is false after a trial', () => {
  expect(accessOf({ settings: live, row: row({ hadTrial: true }), platform: 'ios', now }).trialAvailable).toBe(false);
});

test('sessions: the first is always allowed; more only while it fits', () => {
  const limited = { limited: true, freeMinutes: 4 };
  expect(sessionCheck({ ...limited, used: 0, minutes: 4, first: true })).toEqual({ allowed: true, used: 4, left: 0 });
  expect(sessionCheck({ ...limited, used: 2, minutes: 2, first: false })).toEqual({ allowed: true, used: 4, left: 0 });
  expect(sessionCheck({ ...limited, used: 3, minutes: 2, first: false })).toEqual({ allowed: false, used: 3, left: 1 });
  expect(sessionCheck({ ...limited, used: 4, minutes: 2, first: false })).toEqual({ allowed: false, used: 4, left: 0 });
  // A second "first" the same day (a restart) is counted, never refused.
  expect(sessionCheck({ ...limited, used: 4, minutes: 2, first: true })).toEqual({ allowed: true, used: 6, left: 0 });
  expect(sessionCheck({ limited: false, freeMinutes: 4, used: 8, minutes: 4, first: false })).toEqual({ allowed: true, used: 12, left: null });
});
