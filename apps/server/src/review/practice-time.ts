// Practice minutes (b20-practice-minutes; Hamid, build 20): the learner promises a daily minimum of practice. The phone
// counts active seconds and sends the day's total; the server keeps it per review day and knows when the goal was
// reached. The streak counts the days the goal was reached. Pure: everything is passed in.

export const DAILY_MINUTES = [2, 3, 4] as const; // Hamid 2026-12-12: at least 4, else 3, else 2; no 1-minute goal
export const DEFAULT_MINUTES = 4; // a learner with none saved (every learner from before)
export const MAX_SECONDS = 86_400;
export const RISE_SLACK_S = 60; // a send may be this much ahead of the real time since the last one

export const minutesOf = (saved: number | null | undefined): number => saved ?? DEFAULT_MINUTES;
export const goalSeconds = (minutes: number): number => minutes * 60;

// The seconds to keep after a send. Never down. A rise faster than the real time since the last send (or, with none
// yet today, since the day's first swipe or answer) plus the slack is cut, so a broken clock cannot fake a streak.
export function keptSeconds(p: { kept: number | null; keptAt: Date | null; firstAt: Date | null; sent: number; now: Date }): number {
  const kept = p.kept ?? 0;
  const since = p.keptAt ?? p.firstAt;
  const elapsed = since ? Math.max(0, Math.floor((p.now.getTime() - since.getTime()) / 1000)) : 0;
  return Math.max(kept, Math.min(p.sent, kept + elapsed + RISE_SLACK_S));
}

// The review days that count for the streak. A day with practice time sent counts only when its goal was reached. A
// day with none sent (an app from before this change, or any day before it) counts when it has a swipe, as before.
export function countedDays(swipeDays: readonly string[], practice: readonly { day: string; met: boolean }[]): string[] {
  const timed = new Map(practice.map((p) => [p.day, p.met]));
  const out = swipeDays.filter((d) => !timed.has(d));
  for (const [day, met] of timed) if (met) out.push(day);
  return out;
}
