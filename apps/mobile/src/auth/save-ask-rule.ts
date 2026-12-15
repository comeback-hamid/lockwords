// When the app asks a guest to log in by itself (docs/product.md 8). Pure rules; the state is in save-ask.ts.
// - After a purchase (the paywall calls `askToSaveAfterPurchase`): the log in page at every app open until done.
// - Hamid, 2026-12-14: a kind pop-up once a day from the learner's 2nd practice day, until they log in.
//   A practice day is a review day with a reached goal, as "Rate the app" counts them (src/rate/rule.ts).
export type SaveAskState = { lastShown: string | null; afterPurchase: boolean };
export type Practice = { days: number; lastDay: string | null };
export type Ask = 'after_purchase' | 'daily_ask';

export function shouldAsk({ isGuest, state, practice, today }: { isGuest: boolean; state: SaveAskState; practice: Practice; today: string }): Ask | null {
  if (!isGuest) return null;
  if (state.afterPurchase) return 'after_purchase';
  if (state.lastShown === today) return null;
  const earlierDay = practice.days >= 2 || (practice.days === 1 && practice.lastDay !== null && practice.lastDay !== today);
  return earlierDay ? 'daily_ask' : null;
}
