// Gap sentences at A1 in the 5 content languages, made by the real models (walkthrough 2026-12-08: "No quiero
// pescado; prefiero ______ con su piel y sus alas." was too hard for A1). For each language: the writer makes the
// checks of 12 A1 words, the gap level check (src/llm/gap-level.ts) names the words above A1 and writes the sentence
// again, then a fresh judge call reads the final sentences once more. Prints every sentence and the counts.
//   set -a; . ~/.config/lockwords/secrets.env; set +a; npx tsx scripts/gap-level-try.ts [en,fa,es,ar,de]
import { claudeGapJudge, levelCheckedCheckMaker, type GapJudge, type GapVerdict } from '../src/llm/gap-level.js';
import { claudeQuickCheckMaker } from '../src/llm/quick-checks.js';
import type { Learner } from '../src/plan/learner.js';

const WORDS: Record<string, { native: string; words: string[] }> = {
  en: { native: 'fa', words: ['chicken', 'bread', 'water', 'cheap', 'shop', 'breakfast', 'apple', 'expensive', 'milk', 'bag', 'How much is it?', 'hungry'] },
  fa: { native: 'en', words: ['مرغ', 'نان', 'آب', 'ارزان', 'مغازه', 'صبحانه', 'سیب', 'گران', 'شیر', 'کیف', 'چند است؟', 'گرسنه'] },
  es: { native: 'fa', words: ['pollo', 'pan', 'agua', 'barato', 'tienda', 'desayuno', 'manzana', 'caro', 'leche', 'bolsa', '¿Cuánto cuesta?', 'hambre'] },
  ar: { native: 'en', words: ['دجاج', 'خبز', 'ماء', 'رخيص', 'محل', 'فطور', 'تفاحة', 'غالي', 'حليب', 'كيس', 'بكم هذا؟', 'جائع'] },
  de: { native: 'fa', words: ['Hähnchen', 'Brot', 'Wasser', 'billig', 'Laden', 'Frühstück', 'Apfel', 'teuer', 'Milch', 'Tasche', 'Was kostet das?', 'hungrig'] },
};
const key = process.env.ANTHROPIC_API_KEY;
if (!key) throw new Error('ANTHROPIC_API_KEY is missing');
const langs = (process.argv[2] ?? 'en,fa,es,ar,de').split(',');
const judge = claudeGapJudge(key, fetch, 90_000);
// Remember what the judge said inside the maker, so the report can show the sentence before and after.
const said: GapVerdict[] = [];
const spy: GapJudge = { check: async (l, items) => { const v = await judge.check(l, items); said.push(...v); return v; } };
const maker = levelCheckedCheckMaker(claudeQuickCheckMaker(key, fetch, process.env.OPENAI_API_KEY), spy);
let flaggedFirst = 0, flaggedAfter = 0, dropped = 0, total = 0;
for (const lang of langs) {
  const { native, words } = WORDS[lang]!;
  const learner: Learner = { learningLanguage: lang, nativeLanguage: native, level: 'beginner', knownWords: 300, cefr: 'A1', goal: 'travel', goalOther: null, exam: null, wordsPerDay: 10, name: 'Sam', occupation: null, targetDate: null, targetNote: null, firstWords: null } as Learner;
  said.length = 0;
  const out = await maker.checks(learner, words.map((word) => ({ word })), 'native');
  const finals = out.flatMap((r) => (r?.gap_sentence ? [{ word: String(r.word), sentence: r.gap_sentence }] : []));
  const again = await judge.check(learner, finals);
  console.log(`\n== ${lang} A1 ==`);
  for (const r of out) {
    const first = said.find((v) => v.word.trim().toLowerCase() === String(r?.word).trim().toLowerCase());
    const after = again.find((v) => v.word.trim().toLowerCase() === String(r?.word).trim().toLowerCase());
    const hard = first?.hardWords ?? [];
    console.log(`- ${r?.word}: ${r?.gap_sentence ?? '(gap left out)'}${hard.length ? `   [too hard before: ${hard.join(', ')}]` : ''}${after?.hardWords.length ? `   STILL HARD: ${after.hardWords.join(', ')}` : ''}`);
    total++;
    if (hard.length) flaggedFirst++;
    if (!r?.gap_sentence) dropped++;
    if (after?.hardWords.length) flaggedAfter++;
  }
}
console.log(`\n${total} words: ${flaggedFirst} first sentences had a word above A1 and were written again; ${dropped} gap checks left out; ${flaggedAfter} final sentences still flagged by a second read.`);
