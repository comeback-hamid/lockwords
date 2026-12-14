// Kai chat step 1, part B (design D10 and D11): the options under Kai's lines in the Kai tab. Pure rules, no texts:
// an option is a script key with its kind, or a text the model (or the note's writer) gave.
//
// The kind says who answers the tap (src/kai/tab.ts `turn`): `example`, `gap`, `quiz`, `add`, `another_word`,
// `sentence`, `try_again` and `skip` are answered by the server with no model call; `go_on` starts the count of the
// good stop again; `more`, `about`, `better_way`, `model` and typed text go to the model.
import type { NoteBand } from './note.js';
import { ENGLISH_SCRIPT } from './script.js';

export const OPTION_KINDS = ['example', 'sentence', 'gap', 'quiz', 'add', 'about', 'more', 'try_again', 'better_way', 'another_word', 'skip', 'go_on', 'model'] as const;
export type OptionKind = (typeof OPTION_KINDS)[number];
export type ScriptOpt = { kind: Exclude<OptionKind, 'about' | 'model'>; key: string; values?: Record<string, string> };
export type TextOpt = { kind: 'about' | 'model'; text: string; translation: string | null };
export type Opt = ScriptOpt | TextOpt;

// What just happened, for the fill: the note's example was shown, a word card, a sentence that needs a fix, a good
// sentence, Kai asks for a sentence (`ask`), the app leaves the chat (`moves`), or a plain talk.
export type EndContext = 'talk' | 'example' | 'word' | 'fix' | 'good' | 'ask' | 'moves';

const O = {
  example: { kind: 'example', key: 'noteExample' },
  askExample: { kind: 'example', key: 'replyExample' },
  skip: { kind: 'skip', key: 'replySkip' },
  sentence: { kind: 'sentence', key: 'tabUseIt' },
  gap: { kind: 'gap', key: 'noteGap' },
  quiz: { kind: 'quiz', key: 'tabQuiz' },
  more: { kind: 'more', key: 'tabMore' },
  tryAgain: { kind: 'try_again', key: 'tabTryAgain' },
  betterWay: { kind: 'better_way', key: 'tabBetterWay' },
  anotherWord: { kind: 'another_word', key: 'tabAnotherWord' },
  goOn: { kind: 'go_on', key: 'tabGoOn' },
} as const satisfies Record<string, ScriptOpt>;
export const GO_ON: ScriptOpt = O.goOn;

const dayNumber = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

// The 2 or 3 options under a word note, in this order: the one-tap example; "try it" (a sentence from A2, the gap at
// A0 and A1; left out when the note itself asks for a sentence); then one more: "+ Add {second word}" when the note
// taught a word the learner does not have, else "about me" and "Quiz me on {word}" in turns by day.
export function noteOptions(n: { band: NoteBand; asks: boolean; example: boolean; word: string; second: string | null; about: { text: string; translation: string | null } | null; day: string }): Opt[] {
  const out: Opt[] = [];
  if (n.example) out.push(O.example);
  if (!n.asks) out.push(n.band === 'low' ? O.gap : { kind: 'sentence', key: 'tabWordSentence', values: { word: n.word } });
  const quiz: Opt = { kind: 'quiz', key: 'noteQuiz', values: { word: n.word } };
  if (n.second) out.push({ kind: 'add', key: 'noteAdd', values: { word: n.second } });
  else if (n.about && !isDeadEnd(n.about.text) && dayNumber(n.day) % 2 === 0) out.push({ kind: 'about', text: n.about.text, translation: n.about.translation });
  else out.push(quiz);
  if (out.length < 2) out.push(O.more);
  return out;
}

// What the server adds when the model gave fewer than 2 options. Every one leads to a new Kai answer.
export function fillFor(context: EndContext, band: NoteBand): ScriptOpt[] {
  const tryIt = band === 'low' ? O.gap : O.sentence;
  if (context === 'example') return [tryIt, O.more];
  if (context === 'word') return [tryIt, O.quiz];
  if (context === 'fix') return [O.tryAgain, O.betterWay, O.anotherWord];
  if (context === 'good') return [O.betterWay, O.anotherWord];
  if (context === 'ask') return [O.askExample, O.skip];
  if (context === 'moves') return [];
  return [O.more, O.quiz];
}

// An option that is only a thanks or an OK ends the talk: it is never given. English and the script languages.
export const DEAD_ENDS: readonly string[] = [
  'thanks', 'thank you', 'thank you so much', 'thanks a lot', 'thx', 'ty', 'ok', 'okay', 'k', 'got it', 'i see', 'cool', 'nice', 'great', 'good', 'fine', 'alright', 'all right', 'sure', 'yes', 'no', 'bye', 'goodbye', 'see you', 'understood', 'noted', 'perfect', 'awesome',
  'ممنون', 'ممنونم', 'مرسی', 'متشکرم', 'تشکر', 'سپاس', 'باشه', 'اوکی', 'خب', 'فهمیدم', 'عالی', 'خوبه', 'خداحافظ',
  'gracias', 'muchas gracias', 'vale', 'de acuerdo', 'entendido', 'bien', 'genial', 'adios',
  'merci', 'merci beaucoup', "d'accord", 'daccord', 'compris', 'super',
  'danke', 'danke schon', 'vielen dank', 'alles klar', 'verstanden', 'gut',
  'شكرا', 'شكرا لك', 'شكرا جزيلا', 'حسنا', 'تمام', 'فهمت', 'طيب',
  'спасибо', 'большое спасибо', 'хорошо', 'ладно', 'понятно', 'ок',
  'tesekkurler', 'tesekkur ederim', 'sagol', 'tamam', 'anladim',
  'obrigado', 'obrigada', 'grazie', 'va bene', 'capito', 'ありがとう', 'わかりました', '谢谢', '好的', '謝謝', '감사합니다', '알겠습니다', 'धन्यवाद', 'ठीक है', 'terima kasih', 'cảm ơn', 'dziękuję', 'dzięki',
];
const flat = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/ı/g, 'i')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .trim();
const DEAD = new Set(DEAD_ENDS.map(flat));
// "Thanks!", "OK", "Ok, thanks": every part is a thanks or an OK. "OK, quiz me" is not.
export function isDeadEnd(text: string): boolean {
  const words = flat(text).split(' ').filter(Boolean);
  if (!words.length) return true;
  if (words.length > 6) return false;
  const from = (i: number): boolean => i === words.length || [1, 2, 3].some((n) => i + n <= words.length && DEAD.has(words.slice(i, i + n).join(' ')) && from(i + n));
  return from(0);
}

const englishOf = (o: ScriptOpt) => (ENGLISH_SCRIPT[o.key] ?? '').replace(/\{(\w+)\}/g, (all, k: string) => o.values?.[k] ?? all);
const eq = (a: string, b: string) => flat(a) === flat(b);

// How a Kai tab answer ends (D11): the model's options without dead ends, 3 at most, filled up to 2 with options that
// fit what just happened. "The line ends with a question" is not enough. After a sentence that needs a fix the three
// fixed options come; after a good one the judge's follow-up question and the two fixed ones. `textOf`: an option's
// text as the learner reads it (so the fill never says what the model already offered).
export function endOptions(given: { text: string; translation: string | null }[], context: EndContext, band: NoteBand, textOf: (o: ScriptOpt) => string = englishOf): Opt[] {
  if (context === 'moves') return [];
  const fill = fillFor(context, band);
  if (context === 'fix') return fill;
  const own: Opt[] = [];
  for (const g of given) if (g.text.trim() && !isDeadEnd(g.text) && !own.some((o) => o.kind === 'model' && eq(o.text, g.text))) own.push({ kind: 'model', text: g.text, translation: g.translation });
  if (context === 'good') return [...own.slice(0, 1), ...fill];
  const out = own.slice(0, 3);
  for (const f of fill) if (out.length < 2 && !out.some((o) => o.kind === 'model' && (eq(o.text, textOf(f)) || eq(o.text, englishOf(f))))) out.push(f);
  return out;
}
