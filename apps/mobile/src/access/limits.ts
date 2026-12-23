import type { Access } from './access';

// free-limits (Hamid, 2026-12-14; docs/product.md 9): free = 4 practice minutes a day, counted by the sessions the
// learner starts (the day's first plus each "Practice for N more minutes"). The server says who is limited; these are
// only the sums the screens need. Pure.
export const SESSION_CHOICES = [2, 4, 6] as const; // Hamid, 2026-12-23 (before: 2, 3, 4)
const SHORTEST = 2;

/** The free minutes left today; null = no limit (Pro, trial, not limited, or never read). */
export function freeLeft(access: Access | null, usedMinutes: number): number | null {
  const perDay = access?.limited ? access.limits.practiceMinutesPerDay : null;
  if (perDay == null) return null;
  return Math.max(0, perDay - usedMinutes);
}
/** The "more" session lengths that fit in what is left. */
export const moreChoices = (left: number | null): number[] => SESSION_CHOICES.filter((n) => left === null || n <= left);
/** No session fits any more today. */
export const outOfMinutes = (left: number | null) => left !== null && left < SHORTEST;
/** The learner's pick, or the longest that still fits. */
export function fitPick(pick: number, left: number | null): number {
  const fits = moreChoices(left);
  return fits.includes(pick) ? pick : (fits[fits.length - 1] ?? pick);
}
