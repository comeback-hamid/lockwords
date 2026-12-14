// The daily "Do you remember this word?" notification (feedback item 121, docs/product.md 7.4): the phone's rules.
// The server picks the word of each day (`GET /v1/notifications/words`); the phone decides when it shows and when we
// ask for the permission. Pure: the time is passed in. All days are on the phone's own clock.
import type { components } from '@/api/schema';
import { t } from '@/i18n';

export type DayWord = components['schemas']['NotificationWord'];
export type Planned = { cardId: string; word: string; at: Date };

export const HOUR = 19; // 19:00: the evening, after work or school, before bed
export const QUIET = { from: 22, to: 8 }; // never between 22:00 and 08:00
export const MAX = 7; // iOS keeps 64 waiting notifications at most; we use 7

const two = (n: number) => String(n).padStart(2, '0');
export const localDay = (now: Date) => `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;

// What to schedule: the server's words, each at 19:00 of its day. One a day at most. A time that has passed is left
// out, and so is today when the learner already finished a round today (`doneDay`): we never nag someone who practiced.
export function planFor(words: readonly DayWord[], now: Date, doneDay: string | null): Planned[] {
  const days = new Set<string>();
  const out: Planned[] = [];
  for (const w of words) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w.day);
    if (!match || days.has(w.day) || w.day === doneDay) continue;
    const at = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), HOUR, 0, 0, 0);
    if (at.getTime() <= now.getTime()) continue;
    days.add(w.day);
    out.push({ cardId: w.cardId, word: w.word, at });
    if (out.length === MAX) break;
  }
  return out;
}

// What the phone keeps. firstDay: the day of the first finished round (the install day: onboarding ends with a round).
// rounds: finished rounds, ever. asked: our own question was answered. on: the learner wants the reminder.
// doneDay: the day of the newest finished round.
export type Kept = { firstDay: string | null; rounds: number; asked: boolean; on: boolean; doneDay: string | null; minutes?: number }; // minutes (b20): the daily minimum, for the texts
export const START: Kept = { firstDay: null, rounds: 0, asked: false, on: false, doneDay: null };

export const roundEnded = (kept: Kept, today: string): Kept => ({ ...kept, firstDay: kept.firstDay ?? today, rounds: kept.rounds + 1, doneDay: today });

// When we ask "Can I remind you?": right after a finished round, never on first open and never after the very first
// round. It is the 2nd finished round, or a round finished on a later day than the first one. Once: an answer (yes or
// not now) ends it, and Profile has the switch from then on.
export const mayAsk = (kept: Kept, today: string): boolean =>
  !kept.asked && !kept.on && kept.doneDay === today && kept.firstDay !== null && (kept.rounds >= 2 || today > kept.firstDay);

// The onboarding promise (src/app/onboarding/minutes.tsx): 2 minutes a day. The texts use it when no minutes are kept.
export const PROMISE_MINUTES = 2;

// Hamid, 2026-12-14 (before: five texts, b20): seven reminder texts take turns, a day each, so a week has no repeat.
// Days since 2026-01-01, modulo 7, pick them in order. Every text works with one word or with many: "know" lists the
// day's words and says "this word" when there is one.
export const REMINDER_TEMPLATES = ['promise', 'meaning', 'waiting', 'know', 'garden', 'just', 'one'] as const;
export type ReminderTemplate = (typeof REMINDER_TEMPLATES)[number];
const START_DAY = Date.UTC(2026, 0, 1);
export function reminderTemplate(day: string, _wordCount?: number): ReminderTemplate {
  const [y, m, d] = day.split('-').map(Number);
  const n = Math.round((Date.UTC(y!, m! - 1, d!) - START_DAY) / 86_400_000);
  const k = REMINDER_TEMPLATES.length;
  return REMINDER_TEMPLATES[((n % k) + k) % k]!;
}

// The title and body in the app's language. The words are never translated. minutes = the learner's daily minimum.
export function reminderText(template: ReminderTemplate, minutes: number, day: { word: string; more?: { word: string }[] }): { title: string; body: string } {
  const words = [day.word, ...(day.more ?? []).map((x) => x.word)];
  const word = words[0] ?? '';
  switch (template) {
    case 'promise':
      return { title: t('notifications.reminder.promise.title', { minutes }), body: t('notifications.reminder.promise.body', { minutes }) };
    case 'meaning':
      return { title: t('notifications.reminder.meaning.title', { word }), body: t('notifications.reminder.meaning.body') };
    case 'waiting':
      return { title: t('notifications.reminder.waiting.title', { minutes }), body: t('notifications.reminder.waiting.body', { word }) };
    case 'know':
      return { title: t('notifications.reminder.know.title', { count: words.length }), body: words.join(' · ') };
    case 'garden':
      return { title: t('notifications.reminder.garden.title'), body: t('notifications.reminder.garden.body', { minutes }) };
    case 'just':
      return { title: t('notifications.reminder.just.title', { minutes }), body: t('notifications.reminder.just.body', { word }) };
    case 'one':
      return { title: t('notifications.reminder.one.title', { word }), body: t('notifications.reminder.one.body', { minutes }) };
  }
}
