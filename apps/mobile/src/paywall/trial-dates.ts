import { isRightToLeft } from '@/i18n';

// The dates of a free trial that starts now. The reminder comes 2 days before the end (7 days: on day 5).
const REMIND_BEFORE = 2;
const REMIND_HOUR = 10; // in the morning, the phone's own time

const plusDays = (from: Date, days: number, hour = from.getHours()) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + days, hour, hour === from.getHours() ? from.getMinutes() : 0);

export function trialDates(now: Date, days: number) {
  const remindDay = Math.max(1, days - REMIND_BEFORE);
  return { remindDay, remindOn: plusDays(now, remindDay, REMIND_HOUR), endOn: plusDays(now, days) };
}

// "Dec 20", in the app's language, with the digits the app's other texts use (0 to 9).
export function shortDate(date: Date, language: string): string {
  return inWords(date, language, { month: 'short', day: 'numeric' });
}
// "Monday, December 15": the date on the drawn lock screen.
export function longDate(date: Date, language: string): string {
  return inWords(date, language, { weekday: 'long', month: 'long', day: 'numeric' });
}
// A price inside a right-to-left text: kept together, so "$49.99" does not turn into "49.99$" (Unicode "isolate").
export const inText = (price: string) => (price && isRightToLeft() ? `\u2068${price}\u2069` : price);

function inWords(date: Date, language: string, how: Intl.DateTimeFormatOptions) {
  try {
    return date.toLocaleDateString(`${language}-u-nu-latn`, how);
  } catch {
    return date.toLocaleDateString('en', how);
  }
}
