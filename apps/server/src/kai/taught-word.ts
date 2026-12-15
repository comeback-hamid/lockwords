// The taught word stays in the learned language inside a translation (Hamid, 2026-12-13, build 23: "when you are
// teaching a word, you have to use that specific word in the translation. For example, it's Persian, but you use the
// English word like 'apple' inside the text"). The app shows one language at a time: with the translation switch on,
// a Kai line shows only its translation, so a translation that translates the word away hides what Kai teaches.
//
// Two parts: the rule every prompt that writes translations gets (`taughtWordRule`), and a code check on what comes
// back (`withTaughtWords`): a line that names a taught word but whose translation lost it keeps the line itself as its
// translation, so the app shows the original for that line.

// L = the learned language, in full.
export const taughtWordRule = (L: string) =>
  `When a line teaches, names or adds a ${L} word or phrase (a word card, a word the learner asked about or practices, "added X"), its translation keeps that word or phrase in ${L}, exactly as written in the line. For example, a Persian translation of a line that teaches the English word "apple" keeps "apple" inside the Persian text. A whole ${L} sentence given as an example or a model, a sentence with a gap, and the start of a sentence are never translated, not even partly: the translation has them whole in ${L}.`;

const plain = (text: string) => text.replaceAll('**', '');
const lower = (text: string) => plain(text).toLocaleLowerCase();

// The words a line must keep: each taught word the line names, and each bold part of the line that is part of a taught
// word ("manzana" in a line about "la manzana").
function termsOf(text: string, words: readonly string[]): string[] {
  const line = lower(text);
  const taught = words.map(lower).filter((w) => w.trim() !== '');
  const named = taught.filter((w) => line.includes(w));
  const bold = text
    .split('**')
    .filter((_, i) => i % 2 === 1)
    .map(lower)
    .map((b) => b.trim())
    .filter((b) => b.length >= 2 && taught.some((w) => w.includes(b) || b.includes(w)));
  return [...new Set([...named, ...bold])];
}

export function keepsTaughtWords(text: string, translation: string, words: readonly string[]): boolean {
  const t = lower(translation);
  return termsOf(text, words).every((term) => t.includes(term));
}

// Lines whose translation lost a taught word get the line itself as their translation (shown as the original).
export function withTaughtWords<T extends { text: string; translation: string }>(lines: T[], words: readonly string[]): T[] {
  if (!words.length) return lines;
  return lines.map((l) => (keepsTaughtWords(l.text, l.translation, words) ? l : { ...l, translation: l.text }));
}

// The same for a list of lines with a list of translations (Make a sentence, a question about a word).
export function translationsKeeping(lines: readonly string[], translations: readonly string[], words: readonly string[]): string[] {
  return lines.map((text, i) => (keepsTaughtWords(text, translations[i] ?? '', words) ? translations[i]! : text));
}
