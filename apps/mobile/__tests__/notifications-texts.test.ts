import { setLanguage } from '@/i18n';
import { PROMISE_MINUTES, REMINDER_TEMPLATES, reminderTemplate, reminderText } from '@/notifications/rules';

// Hamid, 2026-12-14: the daily reminder gets 7 texts, one per day of a week, so a week has no repeat. New: the
// learner's own promise, and "Do you know what “word” means?". Short, kind, no guilt. docs/product.md 7.4a.

beforeEach(() => setLanguage('en'));

const days = (from: string, n: number) => {
  const [y, m, d] = from.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const day = new Date(Date.UTC(y!, m! - 1, d! + i));
    return day.toISOString().slice(0, 10);
  });
};

test('7 texts take turns: 7 days in a row never repeat one, with one word or with many', () => {
  expect(REMINDER_TEMPLATES).toHaveLength(7);
  for (const count of [1, 3]) {
    const week = days('2026-12-14', 7).map((day) => reminderTemplate(day, count));
    expect(new Set(week).size).toBe(7);
    expect(reminderTemplate('2026-12-21', count)).toBe(week[0]); // the next week starts again
  }
});

test('the onboarding promise is 2 minutes', () => {
  expect(PROMISE_MINUTES).toBe(2);
});

test('every text in English, with the learner’s minutes and the day’s word', () => {
  const day = { word: 'harvest', more: [{ word: 'mild' }, { word: 'rent' }] };
  const one = { word: 'harvest' };
  const text = (template: (typeof REMINDER_TEMPLATES)[number], d: typeof day | typeof one = day) => reminderText(template, 2, d);
  expect(text('promise')).toEqual({ title: 'Your 2-minute promise', body: 'You promised 2 minutes a day. Keep it today?' });
  expect(text('meaning')).toEqual({ title: 'Do you know what “harvest” means?', body: 'Tap to find out.' });
  expect(text('waiting')).toEqual({ title: 'Your 2 minutes are waiting', body: 'Start with “harvest”.' });
  expect(text('know')).toEqual({ title: 'Do you know these words?', body: 'harvest · mild · rent' });
  expect(text('know', one)).toEqual({ title: 'Do you know this word?', body: 'harvest' });
  expect(text('garden')).toEqual({ title: 'Time to water your words 🌱', body: '2 minutes today, and they keep growing.' });
  expect(text('one')).toEqual({ title: 'Do you remember “harvest”?', body: 'Give it at least 2 minutes today.' });
  expect(text('just')).toEqual({ title: 'Just 2 minutes today?', body: '“harvest” is waiting for you.' });
});

test('in another app language the texts change, the word never does', () => {
  setLanguage('fa');
  const { title } = reminderText('meaning', 2, { word: 'harvest' });
  expect(title).not.toBe('Do you know what “harvest” means?');
  expect(title).toContain('harvest');
});
