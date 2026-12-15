import { shouldAsk, type SaveAskState } from '@/auth/save-ask-rule';

// Hamid, 2026-12-14: a guest who has not logged in sees a kind pop-up once a day from their 2nd practice day, until
// they log in. And after a purchase (the paywall calls the hook) the log in page shows at every app open.
const fresh: SaveAskState = { lastShown: null, afterPurchase: false };
const practice = (days: number, lastDay: string | null) => ({ days, lastDay });
const today = '2026-12-20';

test('first practice day: no pop-up', () => {
  expect(shouldAsk({ isGuest: true, state: fresh, practice: practice(1, today), today })).toBeNull();
  expect(shouldAsk({ isGuest: true, state: fresh, practice: practice(0, null), today })).toBeNull();
});

test('a practice day before today: the pop-up, once that day', () => {
  expect(shouldAsk({ isGuest: true, state: fresh, practice: practice(1, '2026-12-19'), today })).toBe('daily_ask');
  expect(shouldAsk({ isGuest: true, state: fresh, practice: practice(2, today), today })).toBe('daily_ask');
  expect(shouldAsk({ isGuest: true, state: { ...fresh, lastShown: today }, practice: practice(2, today), today })).toBeNull();
  expect(shouldAsk({ isGuest: true, state: { ...fresh, lastShown: '2026-12-19' }, practice: practice(3, today), today })).toBe('daily_ask');
});

test('logged in: never', () => {
  expect(shouldAsk({ isGuest: false, state: { lastShown: null, afterPurchase: true }, practice: practice(5, today), today })).toBeNull();
});

test('after a purchase: the log in page at every open, before the daily pop-up', () => {
  expect(shouldAsk({ isGuest: true, state: { lastShown: today, afterPurchase: true }, practice: practice(0, null), today })).toBe('after_purchase');
});
