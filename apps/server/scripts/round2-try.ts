// Round 2, parts 3 and 8, against the real models (docs/v2/round-2.md). Saves nothing.
//   npx tsx scripts/round2-try.ts            (needs ANTHROPIC_API_KEY in the environment)
// 1. Four learners walk the onboarding chat: prints Kai's questions, the answers Kai read and the plan sentence.
// 2. Three "another example" asks in a row for one word: prints the three answers.
import type { WordAsker } from '../src/llm/ask-word.js';
import { AskSchema } from '../src/llm/ask-word.js';
import { claudeUseItJudge, claudeWordAsker } from '../src/llm/claude.js';
import { askNew, namedExamples, sameExample } from '../src/llm/examples.js';
import { checkTurn, type OnboardingAnswers, type OnboardingTurn } from '../src/kai/onboarding.js';
import { claudeOnboardingKai } from '../src/kai/onboarding-claude.js';
import type { Learner } from '../src/plan/learner.js';
import { claudeSentenceWriter, writeSentence } from '../src/plan/sentence.js';
import { journey, levelCode } from '../src/plan/template.js';

const key = process.env.ANTHROPIC_API_KEY;
if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
let calls = 0, tokensIn = 0, tokensOut = 0;
const counting: typeof fetch = async (url, init) => {
  const res = await fetch(url, init);
  const body = (await res.clone().json().catch(() => null)) as { usage?: { input_tokens?: number; output_tokens?: number } } | null;
  calls++;
  tokensIn += body?.usage?.input_tokens ?? 0;
  tokensOut += body?.usage?.output_tokens ?? 0;
  return res;
};
const today = new Date().toISOString().slice(0, 10);
const base = { goalOther: null, exam: null, wordsPerDay: 10, occupation: null, targetDate: null, targetNote: null, firstWords: null } as const;
// job, goal, what first; `date` answers a date question if Kai asks one.
const PEOPLE: { who: string; learner: Learner; job: string; goal: string; date: string; first: string }[] = [
  { who: 'C1, work, first words "pitch to investors"', learner: { ...base, learningLanguage: 'en', nativeLanguage: 'fa', level: 'advanced', knownWords: 4600, cefr: 'C1', goal: 'work', name: 'Hamid' }, job: 'I am a startup founder', goal: 'Speak in meetings like a native speaker, with confidence', date: 'No date', first: 'Pitch to investors' },
  { who: 'B1, IELTS exam with a date', learner: { ...base, learningLanguage: 'en', nativeLanguage: 'tr', level: 'intermediate', knownWords: 2600, cefr: 'B1', goal: 'exam', exam: 'ielts', name: 'Elif' }, job: 'I study biology', goal: 'Band 7 in IELTS. My exam is on 14 March 2027', date: '14 March 2027', first: 'Academic words' },
  { who: 'A0, travel, speaks Persian', learner: { ...base, learningLanguage: 'en', nativeLanguage: 'fa', level: 'brand_new', knownWords: null, cefr: null, goal: 'travel', name: 'سارا' }, job: 'معلم هستم', goal: 'می‌خواهم در سفر بتوانم با مردم حرف بزنم', date: 'تاریخ ندارم', first: 'در فرودگاه' },
  { who: 'B2, "just for fun"', learner: { ...base, learningLanguage: 'en', nativeLanguage: 'es', level: 'intermediate', knownWords: 3800, cefr: 'B2', goal: 'other', goalOther: 'just for fun', name: 'Lucía' }, job: 'I am a nurse', goal: 'Nothing special, I just enjoy it. Maybe watch series without subtitles', date: 'No date', first: 'You choose for me' },
];

async function onboarding() {
  const kai = claudeOnboardingKai(key!, counting);
  const writer = claudeSentenceWriter(key!, counting);
  for (const p of PEOPLE) {
    console.log(`\n=== ${p.who} ===`);
    const turns: OnboardingTurn[] = [];
    let answers: OnboardingAnswers = {};
    for (let n = 0; n < 5; n++) {
      const input = { learner: p.learner, turns, today };
      const reply = checkTurn(input, await kai.next(input));
      answers = reply.answers;
      const said = reply.lines.map((l) => l.text).join(' ');
      if (reply.done) {
        console.log(`Kai (done): ${said}`);
        break;
      }
      console.log(`Kai Q${n + 1}: ${said}${reply.options ? `   [options: ${reply.options.map((o) => o.text).join(' | ')}]` : ''}`);
      if (reply.lines.some((l) => l.translation)) console.log(`        (${reply.lines.map((l) => l.translation ?? l.text).join(' ')}${reply.options ? `   [${reply.options.map((o) => o.translation ?? o.text).join(' | ')}]` : ''})`);
      const mine = n === 0 ? p.job : n === 1 ? p.goal : /\b(date|when|day)\b/i.test(said) ? p.date : p.first;
      console.log(`Learner: ${mine}`);
      turns.push({ from: 'kai', text: said }, { from: 'user', text: mine });
    }
    console.log(`answers: ${JSON.stringify(answers)}`);
    const learner: Learner = { ...p.learner, occupation: answers.occupation ?? null, targetDate: answers.targetDate ?? null, targetNote: answers.targetNote ?? null, firstWords: answers.firstWords ?? null, goalAnswer: answers.goal ?? null };
    const { from, to } = journey(levelCode(learner));
    const made = await writeSentence(writer, learner, from, to);
    console.log(`Plan.sentence: ${made.sentence}${made.sentenceNative ? `   (${made.sentenceNative})` : ''}`);
    const old = await writeSentence(writer, { ...learner, goalAnswer: null }, from, to);
    console.log(`  an older app (no goal sent): ${old.sentence}`);
  }
}

// The tap option "Show me an example" (the app sends exactly this question), then "another example" twice, for three words.
async function examples() {
  const asker: WordAsker = claudeWordAsker(key!, counting);
  const CARDS = [
    { word: 'flesh out', translation: 'کامل کردن', example: 'I still need to *flesh out* my ideas for the dashboard.' },
    { word: 'deadline', translation: 'مهلت', example: 'My *deadline* is Friday.' },
    { word: 'leave a tip', translation: 'انعام دادن', example: 'We always *leave a tip* at this café.' },
  ];
  for (const card of CARDS) {
    console.log(`\n=== ${card.word}: the tap option, then "another example" twice ===`);
    const given: string[] = [];
    console.log(`The card's own example: ${card.example}`);
    for (const question of ['Show me an example', 'Another example', 'Give me one more example']) {
      const avoid = [card.example, ...given];
      const answer = await askNew(async () => AskSchema.parse(await asker.ask({ ...card, question, learningLanguage: 'English', nativeLanguage: 'Persian', chat: 'target', avoid })), avoid);
      const named = namedExamples(answer);
      console.log(`Learner: ${question}\nKai: ${answer.lines.join(' / ')}\n  kept: ${JSON.stringify(named)}   repeats an old one: ${named.some((e) => avoid.some((a) => sameExample(a, e)))}`);
      given.push(...named);
    }
  }
}

// A typed ask the server's own word list does not catch goes to the judge: it must not be called a wrong sentence.
async function typedAsks() {
  console.log('\n=== Typed asks that reach the judge (flesh out) ===');
  const judge = claudeUseItJudge(key!, counting);
  const avoid = ['I still need to *flesh out* my ideas for the dashboard.'];
  for (const sentence of ['can you show me how to use it?', 'یه جمله بگو لطفا', 'I do not know, help me']) {
    const r = await judge.check({ word: 'flesh out', translation: 'کامل کردن', sentence, learningLanguage: 'English', nativeLanguage: 'Persian', chat: 'target', avoid });
    console.log(`Learner: ${sentence}\nKai (good: ${r.good}): ${r.lines.join(' / ')}`);
  }
}

const only = process.argv[2];
if (only !== 'examples' && only !== 'asks') await onboarding();
if (only !== 'onboarding' && only !== 'asks') await examples();
if (only === 'asks') await typedAsks();
console.log(`\n${calls} model calls, ${tokensIn} tokens in, ${tokensOut} tokens out`);
