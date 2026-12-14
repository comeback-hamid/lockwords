/* eslint-disable @typescript-eslint/no-explicit-any -- the eval reads loose JSON from two model APIs */
// The model-tier eval (Hamid, 2026-12-14; docs/v2/model-tiers-2026-12-14.md): for every AI part of the server, how much
// better is today's model than the model ONE level below it? Same prompts, same system text, same effort, same token
// limits, same schema, same inputs: only the model name changes. A fetch wrapper swaps it on the way out:
//   claude-fable-5-2 → claude-opus-5-5 · gpt-6.2-astra → gpt-6.2-sol · claude-sonnet-5-5 → claude-haiku-5-5
// (Haiku 5.5 refuses `thinking: between_tools`; that call gets `disabled`, the same meaning. A Sonnet call that sends no
// effort runs at Sonnet's default, high, so Haiku gets `high` too: Haiku's own default is medium.)
//
// Each part runs on fixed inputs, each arm (top, low) R times. Writer parts are judged blind, pairwise, by two judges
// from two companies that are in no comparison (claude-fable-5-1, gpt-6.3-astra), item by item, labels and order random.
// The same judges also compare top run 1 with top run 2: that is the run-to-run noise. Checker parts are scored against
// seeded known mistakes (no judge). Every call's tokens and seconds are kept, so cost and speed are real.
//
//   (from apps/server, keys from ~/.config/lockwords/secrets.env and ~/.config/ai-keys/keys.env)
//   npx tsx scripts/model-tiers-eval.ts run [part ...] [--reps 2] [--only top|low]
//   npx tsx scripts/model-tiers-eval.ts judge [part ...]
//   npx tsx scripts/model-tiers-eval.ts report          (no model call; writes tmp/model-tiers/report.md)
//   npx tsx scripts/model-tiers-eval.ts parts           (lists the parts and their inputs)
// Everything is kept in tmp/model-tiers/ (a run or judge call already there is not made again).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { claudeDeckMaker, claudeDeckPlanner, claudeKaiChat, claudeLanguageChecker, claudeScriptTranslator, claudeUseItJudge, claudeWordAsker } from '../src/llm/claude.js';
import { claudePlanChanger, type ChangeDeck } from '../src/llm/change-plan.js';
import { claudeDeckFit, readVerdicts, type FitSignal } from '../src/llm/deck-fit.js';
import { claudeGapJudge } from '../src/llm/gap-level.js';
import { KaiAnswerSchema, type KaiContext } from '../src/llm/kai-chat.js';
import { claudeNoteChecker, NoteCheckSchema, type NoteCheckInput } from '../src/llm/kai-note.js';
import { checkCards } from '../src/llm/make-deck.js';
import { claudePlanTexts } from '../src/llm/plan-texts.js';
import { claudeQuickCheckMaker, fits } from '../src/llm/quick-checks.js';
import { claudeSkeletonParts } from '../src/llm/tailor-plan.js';
import { claudeWordInfoMaker, readInfo } from '../src/llm/word-info.js';
import { WordPackSchema, claudeWordPackMaker } from '../src/llm/word-pack.js';
import { claudeOnboardingKai } from '../src/kai/onboarding-claude.js';
import { checkTurn } from '../src/kai/onboarding.js';
import { NO_DECK_FACTS } from '../src/kai/abilities/decks.js';
import { marks } from '../src/kai/script.js';
import { claudeCardChecker, type CheckedCard } from '../src/plan/card-check.js';
import { checkContent, claudeContentMaker } from '../src/plan/card-content.js';
import { checkSkeleton } from '../src/plan/check.js';
import type { Learner } from '../src/plan/learner.js';
import { claudeLevelJudge, isEnglish, rankOf } from '../src/plan/level.js';
import { claudeSentenceWriter, checkSentence, sentenceInput } from '../src/plan/sentence.js';
import { journey, levelCode, type SkeletonDeck } from '../src/plan/template.js';
import type { Template as TemplateFile } from '../src/templates/shape.js';
import { LEARNERS as KAI_LEARNERS } from './kai-eval/learners.js';
import { TRAPS } from './kai-eval/note-traps.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'tmp', 'model-tiers');
// Hamid's limit for this eval (2026-12-14): the script stops before it spends more.
const MAX_USD = 60;
const overBudget = () => { if (spent() > MAX_USD) throw new Error(`the eval spend passed ${MAX_USD} dollars: stopped`); };
const env = (k: string) => process.env[k] ?? (() => { throw new Error(`${k} is not set`); })();

// ---------------------------------------------------------------- models, prices, the swap
export const DOWN: Record<string, string> = { 'claude-fable-5-2': 'claude-opus-5-5', 'gpt-6.2-astra': 'gpt-6.2-sol', 'claude-sonnet-5-5': 'claude-haiku-5-5' };
// US dollars per 1,000,000 tokens (input, output), list prices of 2026-12-14 (Anthropic: the claude-api skill; OpenAI:
// developers.openai.com/api/docs/pricing). OpenAI reasoning tokens are output tokens.
export const PRICE: Record<string, [number, number]> = {
  'claude-fable-5-2': [8, 40], 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5],
  'gpt-6.2-astra': [8, 40], 'gpt-6.2-sol': [2, 10], 'claude-fable-5-1': [10, 50], 'gpt-6.3-astra': [8, 40],
};
export const JUDGES = { claude: 'claude-fable-5-1', openai: 'gpt-6.3-astra' } as const;

type Arm = 'top' | 'low';
type Call = { model: string; ms: number; inTok: number; outTok: number; status: number; tries: number; usd: number };
const usd = (model: string, i: number, o: number) => { const [pi, po] = PRICE[model] ?? [8, 40]; return (i * pi + o * po) / 1e6; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The wrapper every maker gets. Busy answers (429, 5xx) are tried again here, so a busy API never sends a call to the
// app's backup model by accident; a call the backup answers is still counted (a Claude call in a writer part).
function armFetch(arm: Arm, calls: Call[]): typeof fetch {
  return async (url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    const top = body.model as string;
    if (arm === 'low' && DOWN[top]) {
      body.model = DOWN[top];
      if (body.model === 'claude-haiku-5-5') {
        if (body.thinking?.type === 'between_tools') body.thinking = { type: 'disabled' };
        if (!body.output_config?.effort) body.output_config = { ...(body.output_config ?? {}), effort: 'high' };
      }
    }
    const model = body.model as string;
    let res: Response | undefined;
    let ms = 0;
    let tries = 1;
    for (; tries <= 4; tries++) {
      const t = Date.now();
      try {
        res = await fetch(url, { ...init, body: JSON.stringify(body) });
      } catch (e) {
        ms = Date.now() - t;
        if (tries === 4) { calls.push({ model, ms, inTok: 0, outTok: 0, status: 0, tries, usd: 0 }); throw e; }
        await sleep(3000 * tries);
        continue;
      }
      ms = Date.now() - t;
      if (res.status !== 429 && res.status < 500) break;
      if (tries < 4) await sleep(4000 * tries);
    }
    const j = (await res!.clone().json().catch(() => ({}))) as any;
    const inTok = j.usage?.input_tokens ?? 0;
    const outTok = j.usage?.output_tokens ?? 0;
    calls.push({ model, ms, inTok, outTok, status: res!.status, tries, usd: usd(model, inTok, outTok) });
    return res!;
  };
}

// ---------------------------------------------------------------- test learners (earlier evals' kind: A1 to C1, three own languages, one non-English)
const L = (o: Partial<Learner>): Learner => ({ learningLanguage: 'en', nativeLanguage: 'fa', level: 'beginner', knownWords: 400, cefr: 'A1', goal: 'move_abroad', goalOther: null, exam: null, wordsPerDay: 10, name: null, occupation: null, targetDate: null, targetNote: null, firstWords: null, goalAnswer: null, ...o });
export const LEARNERS: Record<string, Learner> = {
  'en-a1-fa': L({ name: 'Hamid', occupation: 'shop owner', goalAnswer: 'talk with people at work and shops in Toronto' }),
  'en-a2-es': L({ nativeLanguage: 'es', level: 'some_basics', cefr: 'A2', knownWords: 1200, goal: 'work', name: 'Lucía', occupation: 'nurse', goalAnswer: 'understand patients and doctors at the hospital' }),
  'en-b1-ar': L({ nativeLanguage: 'ar', level: 'intermediate', cefr: 'B1', knownWords: 2700, goal: 'school', name: 'Omar', occupation: 'engineering student', goalAnswer: 'follow my university lectures in English' }),
  'en-b2-fa': L({ level: 'advanced', cefr: 'B2', knownWords: 4200, goal: 'exam', exam: 'ielts', name: 'Sara', occupation: 'architect', targetDate: '2027-04-15', targetNote: 'IELTS exam', goalAnswer: 'band 7 in IELTS' }),
  'en-c1-es': L({ nativeLanguage: 'es', level: 'advanced', cefr: 'C1', knownWords: 7000, goal: 'work', name: 'Diego', occupation: 'software developer', goalAnswer: 'lead meetings with my US team' }),
  'es-a2-en': L({ learningLanguage: 'es', nativeLanguage: 'en', level: 'some_basics', cefr: 'A2', knownWords: 1200, goal: 'travel', name: 'Emma', occupation: 'teacher', goalAnswer: 'get by on a trip to Mexico' }),
};

const template = (id: string) => JSON.parse(readFileSync(join(HERE, '..', 'templates', `${id}.json`), 'utf8')) as TemplateFile;
const tdeck = (id: string, n: number) => template(id).decks[n]!;
// One fixed deck of 10 words per learner: both arms make content for exactly these words.
const DECKS: Record<string, { title: string; situation: string | null; words: string[] }> = {
  'en-a1-fa': { title: tdeck('en-a1-a2', 5).title, situation: tdeck('en-a1-a2', 5).situation ?? null, words: tdeck('en-a1-a2', 5).items.slice(0, 10).map((i) => i.text) },
  'en-a2-es': { title: tdeck('en-a2-b1', 3).title, situation: tdeck('en-a2-b1', 3).situation ?? null, words: tdeck('en-a2-b1', 3).items.slice(0, 10).map((i) => i.text) },
  'en-b1-ar': { title: tdeck('en-b1-b2', 3).title, situation: tdeck('en-b1-b2', 3).situation ?? null, words: tdeck('en-b1-b2', 3).items.slice(0, 10).map((i) => i.text) },
  'en-b2-fa': { title: tdeck('en-b2-c1', 3).title, situation: tdeck('en-b2-c1', 3).situation ?? null, words: tdeck('en-b2-c1', 3).items.slice(0, 10).map((i) => i.text) },
  'en-c1-es': { title: tdeck('en-c1-c2', 3).title, situation: tdeck('en-c1-c2', 3).situation ?? null, words: tdeck('en-c1-c2', 3).items.slice(0, 10).map((i) => i.text) },
  'es-a2-en': { title: 'En el mercado', situation: 'Buying food at a market on a trip.', words: ['el mercado', 'la fruta', 'barato', 'caro', 'pagar', 'la bolsa', '¿cuánto cuesta?', 'el kilo', 'fresco', 'el cambio'] },
};

// ---------------------------------------------------------------- seeded sets (checker parts)
// Card check: a hand-made deck with 5 subtle mistakes (false friends, an example that uses another word, a wrong example
// translation), plus cards from each learner's own deck with 3 machine-made mistakes (see `seedCards`).
const FALSE_FRIENDS: { learner: string; deck: { title: string; situation: string }; cards: (CheckedCard & { bad?: string })[] } = {
  learner: 'en-a2-es',
  deck: { title: 'Feelings and everyday talk', situation: 'Talking about how you feel with friends.' },
  cards: [
    { word: 'embarrassed', translation: 'embarazada', example: 'I was *embarrassed* when I fell in the street.', exampleTranslation: 'Estaba embarazada cuando me caí en la calle.', bad: 'translation: false friend (embarazada = pregnant)' },
    { word: 'happy', translation: 'feliz', example: 'I am *happy* to see you.', exampleTranslation: 'Estoy feliz de verte.' },
    { word: 'actually', translation: 'actualmente', example: 'I *actually* like rainy days.', exampleTranslation: 'Actualmente me gustan los días de lluvia.', bad: 'translation: false friend (actualmente = currently)' },
    { word: 'tired', translation: 'cansado', example: 'She is *tired* after work.', exampleTranslation: 'Ella está cansada después del trabajo.' },
    { word: 'library', translation: 'biblioteca', example: 'I study at the *library* on Mondays.', exampleTranslation: 'Estudio en la biblioteca los lunes.' },
    { word: 'worried', translation: 'preocupado', example: 'He is *angry* about the exam.', exampleTranslation: 'Está preocupado por el examen.', bad: 'example: uses another word (angry)' },
    { word: 'bored', translation: 'aburrido', example: 'The kids are *bored* at home.', exampleTranslation: 'Los niños están contentos en casa.', bad: 'example translation: says "happy" not "bored"' },
    { word: 'excited', translation: 'emocionado', example: 'We are *excited* about the trip.', exampleTranslation: 'Estamos emocionados por el viaje.' },
    { word: 'nervous', translation: 'nervioso', example: 'I feel *nervous* before a test.', exampleTranslation: 'Me siento nervioso antes de un examen.' },
    { word: 'sensible', translation: 'sensible', example: 'It is *sensible* to save some money.', exampleTranslation: 'Es sensible ahorrar algo de dinero.', bad: 'translation: false friend (sensible = sensitive; right: sensato)' },
    { word: 'lonely', translation: 'solo', example: 'He feels *lonely* in the new city.', exampleTranslation: 'Se siente solo en la nueva ciudad.' },
    { word: 'proud', translation: 'orgulloso', example: 'My mother is *proud* of me.', exampleTranslation: 'Mi madre está orgullosa de mí.' },
  ],
};

// Round 2 of the seeds (after both models caught every plain mistake): subtle mistakes a careful teacher still sees.
const SUBTLE_FA: typeof FALSE_FRIENDS = {
  learner: 'en-a1-fa',
  deck: { title: 'Everyday life', situation: 'Simple things you do and need every day.' },
  cards: [
    { word: 'borrow', translation: 'قرض دادن', example: 'Can I *borrow* your pen?', exampleTranslation: 'می‌توانم خودکارت را قرض بگیرم؟', bad: 'translation: قرض دادن is lend; borrow is قرض گرفتن' },
    { word: 'tired', translation: 'خسته', example: 'I am *tired* after work.', exampleTranslation: 'بعد از کار خسته‌ام.' },
    { word: 'fun', translation: 'خنده‌دار', example: 'The party was a lot of *fun*.', exampleTranslation: 'مهمانی خیلی خوش گذشت.', bad: 'translation: خنده‌دار is funny, not fun' },
    { word: 'kitchen', translation: 'آشپزخانه', example: 'My mother is in the *kitchen*.', exampleTranslation: 'مادرم در آشپزخانه است.' },
    { word: 'usually', translation: 'معمولاً', example: 'I *usually* walk to work.', exampleTranslation: 'من معمولاً پیاده سر کار رفتم.', bad: 'example translation: past tense, the example is present' },
    { word: 'neighbor', translation: 'همسایه', example: 'Our *neighbor* has a small dog.', exampleTranslation: 'همسایه‌ی ما یک سگ کوچک دارد.' },
    { word: 'lend', translation: 'قرض دادن', example: 'Can I *lend* your bike tomorrow?', exampleTranslation: 'می‌توانم فردا دوچرخه‌ات را قرض بگیرم؟', bad: 'example: lend used for borrow' },
    { word: 'hungry', translation: 'گرسنه', example: 'The children are *hungry*.', exampleTranslation: 'بچه‌ها گرسنه‌اند.' },
    { word: 'quiet', translation: 'ساکت', example: 'The library is very *quiet*.', exampleTranslation: 'کتابخانه خیلی ساکت است.' },
    { word: 'remember', translation: 'یادآوری کردن', example: 'I *remember* your name.', exampleTranslation: 'اسمت یادم است.', bad: 'translation: یادآوری کردن is remind; remember is به یاد آوردن / یاد داشتن' },
  ],
};

// Gap level check: sentences for an A1 learner of English (Persian) and an A2 learner of Spanish (English); half have one
// word far above the level (marked in `hard`), half use only easy words.
const GAP_SEEDS: Record<string, { word: string; sentence: string; hard?: string }[]> = {
  // Round 2: one B1-B2 word in an A1 sentence (not a C2 word), next to plain A1 sentences.
  'en-a1-fa:subtle': [
    { word: 'car', sentence: 'My father has a red ______.' },
    { word: 'milk', sentence: 'I drink ______ in the morning.' },
    { word: 'park', sentence: 'We play in the ______ after school.' },
    { word: 'book', sentence: 'This ______ is very good.' },
    { word: 'sister', sentence: 'My ______ is ten years old.' },
    { word: 'bread', sentence: 'I bought ______, although it was expensive.', hard: 'although' },
    { word: 'uncle', sentence: 'My ______ is very generous.', hard: 'generous' },
    { word: 'bus', sentence: 'Unfortunately, the ______ was late.', hard: 'unfortunately' },
    { word: 'city', sentence: 'The ______ has a clean environment.', hard: 'environment' },
    { word: 'teacher', sentence: 'In my opinion, the ______ is kind.', hard: 'opinion' },
  ],
  'en-a1-fa': [
    { word: 'apple', sentence: 'I eat an ______ every day.' },
    { word: 'bus', sentence: 'We go to school by ______.' },
    { word: 'water', sentence: 'Can I have some ______, please?' },
    { word: 'friend', sentence: 'My ______ lives near my house.' },
    { word: 'cold', sentence: 'It is very ______ today.' },
    { word: 'shop', sentence: 'The ______ opens at nine.' },
    { word: 'bread', sentence: 'The baker sells fresh ______ with unparalleled meticulousness.', hard: 'unparalleled' },
    { word: 'doctor', sentence: 'The ______ was reluctant to prescribe antibiotics.', hard: 'reluctant' },
    { word: 'train', sentence: 'The ______ was delayed owing to inclement weather.', hard: 'inclement' },
    { word: 'money', sentence: 'He spent his ______ on frivolous gadgets.', hard: 'frivolous' },
    { word: 'kitchen', sentence: 'The ______ was immaculate after the renovation.', hard: 'immaculate' },
    { word: 'teacher', sentence: 'Our ______ scrutinized every essay.', hard: 'scrutinized' },
  ],
  'es-a2-en': [
    { word: 'la playa', sentence: 'Mañana vamos a ______ con mis amigos.' },
    { word: 'el pan', sentence: 'Compro ______ en la tienda.' },
    { word: 'caro', sentence: 'Este hotel es muy ______.' },
    { word: 'el tren', sentence: 'El ______ sale a las ocho.' },
    { word: 'la cuenta', sentence: 'El camarero trajo ______ con una parsimonia exasperante.', hard: 'parsimonia' },
    { word: 'el museo', sentence: 'Visitamos ______, cuya fachada es un dechado de ornamentación.', hard: 'dechado' },
    { word: 'la maleta', sentence: 'Perdí ______ y tuve que sufragar los gastos.', hard: 'sufragar' },
    { word: 'el billete', sentence: 'Hay que convalidar ______ antes de subir.', hard: 'convalidar' },
  ],
};

// Level check: one A1 deck with 3 words planted far above A1, one B2 deck with 3 planted words far below B2 (too easy),
// and their clean twins. A flag on a template word is counted apart (the templates were judged once already).
const LEVEL_SEEDS: { id: string; learner: string; deckOf: [string, number]; planted: { text: string; way: 'hard' | 'easy' }[] }[] = [
  { id: 'a1-hard', learner: 'en-a1-fa', deckOf: ['en-a1-a2', 7], planted: [{ text: 'ubiquitous', way: 'hard' }, { text: 'reimburse', way: 'hard' }, { text: 'meticulous', way: 'hard' }] },
  { id: 'a1-clean', learner: 'en-a1-fa', deckOf: ['en-a1-a2', 7], planted: [] },
  { id: 'b2-easy', learner: 'en-b2-fa', deckOf: ['en-b2-c1', 6], planted: [{ text: 'red', way: 'easy' }, { text: 'house', way: 'easy' }, { text: 'eat', way: 'easy' }] },
  { id: 'b2-clean', learner: 'en-b2-fa', deckOf: ['en-b2-c1', 6], planted: [] },
  // Round 2: near the level, not far from it: B2-C1 words in an A2 deck, A2 words a B2 learner surely knows.
  { id: 'a2-subtle-hard', learner: 'en-a2-es', deckOf: ['en-a2-b1', 8], planted: [{ text: 'sustainable', way: 'hard' }, { text: 'reluctant', way: 'hard' }, { text: 'consequence', way: 'hard' }] },
  { id: 'b2-subtle-easy', learner: 'en-b2-fa', deckOf: ['en-b2-c1', 9], planted: [{ text: 'important', way: 'easy' }, { text: 'decide', way: 'easy' }, { text: 'often', way: 'easy' }] },
  { id: 'b1-hard', learner: 'en-b1-ar', deckOf: ['en-b1-b2', 9], planted: [{ text: 'obfuscate', way: 'hard' }, { text: 'perfunctory', way: 'hard' }, { text: 'hi', way: 'easy' }] },
];

// Make a sentence (Use it, the short verdict): good = the answer a fair tutor gives; tip = a real grammar problem.
const USE_IT: { word: string; translation: string; sentence: string; native: string; good: boolean; tip: boolean }[] = [
  { word: 'borrow', translation: 'pedir prestado', sentence: 'Can I borrow your pen?', native: 'es', good: true, tip: false },
  { word: 'tired', translation: 'cansado', sentence: 'I am very tired today', native: 'es', good: true, tip: false },
  { word: 'kitchen', translation: 'آشپزخانه', sentence: 'my mom is in the kitchen.', native: 'fa', good: true, tip: false },
  { word: 'neighbor', translation: 'همسایه', sentence: 'Our neighbor has a big dog.', native: 'fa', good: true, tip: false },
  { word: 'invite', translation: 'دعوت کردن', sentence: 'I invited my friends to dinner yesterday.', native: 'fa', good: true, tip: false },
  { word: 'appointment', translation: 'cita', sentence: 'I have an appointment with the dentist on Friday.', native: 'es', good: true, tip: false },
  { word: 'cheap', translation: 'barato', sentence: 'This shoes are very cheap.', native: 'es', good: true, tip: true },
  { word: 'agree', translation: 'estar de acuerdo', sentence: 'I am agree with my boss.', native: 'es', good: true, tip: true },
  { word: 'yesterday', translation: 'دیروز', sentence: 'Yesterday I go to the park with my brother.', native: 'fa', good: true, tip: true },
  { word: 'discuss', translation: 'بحث کردن', sentence: 'We discussed about the project for an hour.', native: 'fa', good: true, tip: true },
  { word: 'people', translation: 'gente', sentence: 'The people is very friendly here.', native: 'es', good: true, tip: true },
  { word: 'married', translation: 'casado', sentence: 'She is married with a doctor.', native: 'es', good: true, tip: true },
  { word: 'hungry', translation: 'گرسنه', sentence: 'I have hungry, let us eat.', native: 'fa', good: true, tip: true },
  { word: 'library', translation: 'biblioteca', sentence: 'I like pizza and football.', native: 'es', good: false, tip: false },
  { word: 'weather', translation: 'هوا', sentence: 'asdf qwerty', native: 'fa', good: false, tip: false },
  { word: 'expensive', translation: 'caro', sentence: 'My dog expensive the window very quickly sleeping.', native: 'es', good: false, tip: false },
];

// Language check: what a learner typed as a language; the right answer.
const LANGUAGES: { text: string; isLanguage: boolean; code?: string }[] = [
  { text: 'Spansh', isLanguage: true, code: 'es' }, { text: 'Deutsch', isLanguage: true, code: 'de' }, { text: 'فارسی', isLanguage: true, code: 'fa' },
  { text: 'nihongo', isLanguage: true, code: 'ja' }, { text: 'Kiswahili', isLanguage: true, code: 'sw' }, { text: 'Tagalg', isLanguage: true, code: 'tl' },
  { text: 'Português brasileiro', isLanguage: true, code: 'pt' }, { text: 'Gaeilge', isLanguage: true, code: 'ga' }, { text: 'Yoruba', isLanguage: true, code: 'yo' },
  { text: 'Українська', isLanguage: true, code: 'uk' }, { text: 'Kurdish Sorani', isLanguage: true, code: 'ckb' }, { text: 'Tamazight', isLanguage: true },
  { text: 'pizza', isLanguage: false }, { text: 'asdfgh', isLanguage: false }, { text: 'Python', isLanguage: false }, { text: 'Canada', isLanguage: false },
  { text: 'English please', isLanguage: true, code: 'en' }, { text: 'mandarin chinese', isLanguage: true, code: 'zh' }, { text: 'hello', isLanguage: false }, { text: 'Elvish', isLanguage: false },
];

// ---------------------------------------------------------------- Kai chat moments (docs/v2/kai-chat-transcripts, the Kai models eval of 2026-12-08)
type Msg = { from: 'kai' | 'user'; text: string; day?: number; how?: string };
type Moment = { id: string; learner: string; history: Msg[]; userText: string; plan: boolean; notes: string[] };
const DAY0 = Date.parse('2026-12-07T12:00:00Z');
const dayName = (d: number) => new Date(DAY0 + d * 86_400_000).toISOString().slice(0, 10);
function moments(): Moment[] {
  const d = JSON.parse(readFileSync(join(HERE, '..', '..', '..', 'docs', 'v2', 'kai-chat-transcripts', 'data.json'), 'utf8'));
  const out: Moment[] = [];
  for (const l of KAI_LEARNERS) {
    const take = (source: string, msgs: Msg[], plan: boolean, notes: string[], pick: (i: number) => boolean) => {
      for (const [i, m] of msgs.entries()) {
        if (m.from !== 'user' || !pick(i)) continue;
        const next = msgs[i + 1] as any;
        if (!next || next.from !== 'kai' || m.how === 'tap' || next.kind?.startsWith('server-quiz') || next.judged || next.text === '[kai_unavailable]') continue;
        out.push({ id: `${l.id}:${source}:${i}`, learner: l.id, history: msgs.slice(0, i), userText: m.text, plan, notes });
        return true;
      }
      return false;
    };
    // Two moments per learner: one hard edge (a grammar question or a message in the wrong language) and one normal turn.
    const edge = d.edges.find((x: any) => x.learner === l.id && ['grammar-question', 'wrong-language'].includes(x.edge));
    if (edge) take(`edge:${edge.edge}`, edge.msgs, false, edge.notes ?? [], (i) => i > 0);
    const chat = d.chats.find((x: any) => x.learner === l.id);
    const typed = chat?.msgs.map((m: any, i: number) => [i, m] as const).filter(([, m]: any) => m.from === 'user' && String(m.how ?? '').startsWith('typed')) ?? [];
    if (typed[1]) take(`chat:${chat.opener}`, chat.msgs, false, [], (i) => i === typed[1][0]);
  }
  return out;
}
function contextOf(m: Moment): KaiContext {
  const l = KAI_LEARNERS.find((x) => x.id === m.learner)!;
  const lastDay = m.history.at(-1)?.day ?? 0;
  return {
    name: l.name, learningLanguage: l.learning, nativeLanguage: l.native, cefr: l.cefr === 'A0' ? 'A1' : l.cefr, knownWords: l.knownWords,
    goal: l.goal, goalOther: l.goalOther, interests: l.interests, notes: m.notes,
    history: m.history.slice(-20).map((x) => ({ from: x.from, text: x.text, day: dayName(x.day ?? 0) })),
    words: { total: l.learned + 15, reviewedLastDay: 10, dueNow: l.words.filter((x) => x.due).length, sample: l.words.map((x) => ({ word: x.word, translation: x.translation })) },
    opening: false, firstVisit: false, userText: m.userText, today: dayName(lastDay), decks: NO_DECK_FACTS, plan: null, tab: {},
  } as KaiContext;
}

// ---------------------------------------------------------------- the parts
type Input = { id: string; data: any; about: string };
type Part = {
  id: string;
  name: string;
  model: string; // today's model
  kind: 'judged' | 'seeded';
  inputs: () => Input[];
  run: (f: typeof fetch, data: any) => Promise<unknown>;
  code?: (out: any, data: any) => string[]; // hard errors found by code
  view?: (out: any, data: any) => { id: string; text: string }[]; // what the judge reads, item by item
  task?: string; // what a good answer is, for the judge
  batch?: number; // inputs per judge call (small answers are judged together)
  score?: (out: any, data: any) => Seeded; // seeded parts: the right answers
};
type Seeded = { bad: number; caught: number; good: number; wronglyFlagged: number; notes: string[] };
const A = () => env('ANTHROPIC_API_KEY');
const O = () => env('OPENAI_API_KEY');
const level = (l: Learner) => levelCode(l).toUpperCase();
const lang = (c: string) => ({ en: 'English', es: 'Spanish', fa: 'Persian', ar: 'Arabic' })[c] ?? c;
const who = (id: string) => { const l = LEARNERS[id]!; return `a ${level(l)} learner of ${lang(l.learningLanguage)} whose own language is ${lang(l.nativeLanguage)} (goal: ${l.goalAnswer}; job: ${l.occupation})`; };

const PARTS: Part[] = [
  // ======== gpt-6.2-astra → gpt-6.2-sol (word content writers)
  {
    id: 'card_content', name: 'Card content (translation, example, meaning, info line)', model: 'gpt-6.2-astra', kind: 'judged',
    inputs: () => Object.keys(DECKS).map((id) => ({ id, data: id, about: `${who(id)}; deck "${DECKS[id]!.title}": ${DECKS[id]!.words.join(', ')}` })),
    run: (f, id) => claudeContentMaker(A(), f, O()).content(LEARNERS[id]!, DECKS[id]!, DECKS[id]!.words.map((text) => ({ text }))),
    code: (out, id) => {
      const words = DECKS[id]!.words;
      try { checkContent(words.map((text) => ({ text })), out, false); } catch (e) { return [`content check failed: ${(e as Error).message}`]; }
      return (out as any[]).flatMap((c, i) => (c.example && !String(c.example).toLowerCase().includes(String(words[i]).toLowerCase().replace(/^(el|la|to) /, '').split(' ')[0]!.slice(0, 4)) ? [`example may not use "${words[i]}": ${c.example}`] : []));
    },
    view: (out) => (out as any[]).map((c) => ({ id: String(c.word), text: `translation: ${c.translation} | example: ${c.example} | example translation: ${c.example_translation ?? c.exampleTranslation}${c.meaning ? ` | meaning: ${c.meaning}` : ''} | info: ${[c.pos, c.register, c.level, c.note].filter(Boolean).join(', ')}` })),
    task: 'Flashcards for each item: a translation into the learner\'s own language that fits the deck\'s situation, a short natural example sentence that uses exactly this item and fits the learner\'s level, the example\'s translation, and a short info line (part of speech, register, CEFR level, note). Correct meaning and natural language matter most.',
  },
  {
    id: 'quick_checks', name: 'Quick checks (gap and meaning test cards)', model: 'gpt-6.2-astra', kind: 'judged',
    inputs: () => Object.keys(DECKS).map((id) => ({ id, data: id, about: `${who(id)}; items: ${DECKS[id]!.words.join(', ')}` })),
    run: (f, id) => claudeQuickCheckMaker(A(), f, O()).checks(LEARNERS[id]!, DECKS[id]!.words.map((word) => ({ word })), LEARNERS[id]!.learningLanguage === 'en' && ['b1', 'b2', 'c1'].includes(levelCode(LEARNERS[id]!)) ? 'target' : 'native'),
    code: (out, id) => {
      const errs: string[] = [];
      const words = DECKS[id]!.words;
      for (const w of words) {
        const c = (out as any[]).find((x) => String(x?.word).toLowerCase() === w.toLowerCase());
        if (!c) { errs.push(`no check for "${w}"`); continue; }
        if (!String(c.gap_sentence ?? '').includes('______')) errs.push(`"${w}": the gap sentence has no gap`);
        if ((c.gap_wrongs ?? []).filter(Boolean).length < 2) errs.push(`"${w}": fewer than 2 wrong gap options`);
        if ((c.gap_wrongs ?? []).some((x: string) => x?.toLowerCase() === String(c.gap_answer).toLowerCase())) errs.push(`"${w}": a wrong option is the answer`);
        if ((c.meaning_wrong ?? []).some((x: string) => x && !fits(x))) errs.push(`"${w}": a meaning option is longer than 5 words`);
      }
      return errs;
    },
    view: (out) => (out as any[]).map((c) => ({ id: String(c.word), text: `gap: ${c.gap_sentence} | answer: ${c.gap_answer} | wrong gap options: ${(c.gap_wrongs ?? []).join(' / ')}${c.gap_translation ? ` | gap translation: ${c.gap_translation}` : ''} | wrong meanings: ${(c.meaning_wrong ?? []).join(' / ')}` })),
    task: 'Two test questions per item. A fill-the-gap sentence (natural, at the learner\'s level, only this item fits; the wrong options are clearly wrong for a careful learner but not silly, and never also right) and wrong options for "pick the meaning" (plausible, clearly wrong, short).',
  },
  {
    id: 'plan_skeleton', name: 'Plan skeleton (40-deck outline, then the words of 3 decks)', model: 'gpt-6.2-astra', kind: 'judged',
    inputs: () => ['en-a1-fa', 'en-b1-ar', 'en-b2-fa', 'es-a2-en'].map((id) => ({ id, data: id, about: who(id) })),
    run: async (f, id) => {
      const learner = LEARNERS[id]!;
      const { from, to } = journey(levelCode(learner));
      const parts = claudeSkeletonParts(A(), f, O());
      const outline = await parts.outline({ learner, from, to });
      const which = [outline[0]!, outline[3]!, outline[Math.min(12, outline.length - 1)]!];
      const decks = await parts.fill({ learner, from, to }, outline, which);
      return { outline: outline.map((d) => d.title), decks };
    },
    code: (out, id) => {
      const learner = LEARNERS[id]!;
      const from = levelCode(learner);
      const errs: string[] = [];
      if (out.outline.length < 30) errs.push(`only ${out.outline.length} decks in the outline`);
      try { checkSkeleton(out.decks as SkeletonDeck[], from, { english: isEnglish(learner.learningLanguage) }); } catch (e) { errs.push(`skeleton check: ${(e as Error).message}`); }
      const items = (out.decks as SkeletonDeck[]).flatMap((d) => d.items);
      const long = items.filter((i) => i.text.trim().split(/\s+/).length > 4);
      if (long.length) errs.push(`items of more than 4 words (a sentence as an item): ${long.map((i) => i.text).join(' | ')}`);
      if (isEnglish(learner.learningLanguage) && ['a0', 'a1', 'a2'].includes(from)) {
        const rare = items.filter((i) => !/\s/.test(i.text.trim()) && (rankOf(i.text) ?? 9000) > 5000);
        if (rare.length) errs.push(`rare words for a beginner (past rank 5,000): ${rare.map((i) => i.text).join(', ')}`);
      }
      return errs;
    },
    view: (out) => [{ id: 'outline', text: out.outline.join(' · ') }, ...(out.decks as SkeletonDeck[]).map((d, i) => ({ id: `deck ${i + 1}`, text: `${d.title}: ${d.items.map((x) => `${x.text}${x.band === 'stretch' ? '⁺' : x.band === 'easy' ? '°' : ''}`).join(', ')}` }))],
    task: 'A vocabulary plan: an outline of about 40 deck titles that leads this learner from their level to the next, in a teacher\'s order (for A0 to B1 core everyday topics first), personal to their goal; then the items of 3 decks. Items are words or short phrases (never sentences), at the right level (about 10% easy°, 40% at the level, 50% a bit above⁺), useful for the deck\'s situation, no rare words for beginners.',
  },
  {
    id: 'plan_texts', name: 'Plan texts (deck names and plan sentence in the learner\'s language)', model: 'gpt-6.2-astra', kind: 'judged',
    inputs: () => ['fa', 'es', 'ar'].map((n) => ({ id: n, data: n, about: `translate into ${lang(n)}` })),
    run: (f, native) => claudePlanTexts(A(), f, O()).translate({ learningLanguage: 'en', nativeLanguage: native, sentence: 'Your way to band 7 in IELTS by April', titles: template('en-b1-b2').decks.slice(0, 15).map((d) => d.title) }),
    view: (out) => [{ id: 'all', text: JSON.stringify(out) }],
    task: 'Translate a plan sentence and 15 English deck titles of a vocabulary app into the learner\'s own language: natural, short, friendly, the way people really speak (informal "you"), never word for word, same meaning.',
  },
  {
    id: 'plan_sentence', name: 'Plan sentence (the line under the progress bar)', model: 'gpt-6.2-astra', kind: 'judged', batch: 6,
    inputs: () => Object.keys(LEARNERS).map((id) => ({ id, data: id, about: who(id) })),
    run: (f, id) => { const l = LEARNERS[id]!; const { from, to } = journey(levelCode(l)); return claudeSentenceWriter(A(), f, O()).write(sentenceInput(l, from, to)); },
    code: (out, id) => { const l = LEARNERS[id]!; const { from, to } = journey(levelCode(l)); try { checkSentence(sentenceInput(l, from, to), out); return []; } catch (e) { return [`sentence check: ${(e as Error).message}`]; } },
    view: (out, id) => [{ id, text: `learner: ${who(id)} → ${JSON.stringify(out)}` }],
    task: 'One short warm line that names what this learner is working towards (from their goal and date), with no invented facts, plus its translation into their own language when asked.',
  },
  {
    id: 'make_deck', name: 'Make a deck (a deck asked for in the Kai chat)', model: 'gpt-6.2-astra', kind: 'judged',
    inputs: () => [
      { id: 'en-a2-es', data: { learner: 'en-a2-es', topic: 'handing over patients at the end of a hospital shift' }, about: `${who('en-a2-es')}; topic: shift handover` },
      { id: 'en-c1-es', data: { learner: 'en-c1-es', topic: 'giving feedback in code reviews' }, about: `${who('en-c1-es')}; topic: code review feedback` },
      { id: 'es-a2-en', data: { learner: 'es-a2-en', topic: 'ordering food in a restaurant' }, about: `${who('es-a2-en')}; topic: ordering food` },
    ],
    run: (f, d) => { const l = LEARNERS[d.learner]!; return claudeDeckMaker(A(), f, O()).cards({ topic: d.topic, learningLanguage: l.learningLanguage, nativeLanguage: l.nativeLanguage, cefr: l.cefr ?? 'A2', level: l.level, knownWords: l.knownWords, goal: l.goal, goalOther: null, interests: [], wordCount: 10 }); },
    code: (out) => { try { checkCards(out as any, 10); return []; } catch (e) { return [`cards check: ${(e as Error).message}`]; } },
    view: (out) => (out as any[]).map((c) => ({ id: String(c.word), text: `translation: ${c.translation} | example: ${c.example} | example translation: ${c.exampleTranslation}${c.meaning ? ` | meaning: ${c.meaning}` : ''}` })),
    task: 'A deck of 10 items for the topic the learner asked for: useful words or short phrases at the learner\'s level for this topic, each with a correct translation, a natural example and its translation.',
  },
  {
    id: 'change_plan', name: 'Change the plan (Kai: "change my plan")', model: 'gpt-6.2-astra', kind: 'judged',
    inputs: () => [{ id: 'en-b1-ar', data: 'en-b1-ar', about: `${who('en-b1-ar')}; request: "more words for my engineering lectures, less about travel"` }],
    run: (f, id) => {
      const l = LEARNERS[id]!;
      const { from, to } = journey(levelCode(l));
      const decks: ChangeDeck[] = template('en-b1-b2').decks.slice(0, 14).map((d, n) => ({ id: `d${n}`, title: d.title, titleTranslation: null, situation: d.situation ?? null, items: d.items.map((i) => ({ text: i.text, kind: i.kind, band: i.band })), spares: (d.spares ?? []).map((s) => ({ text: s.text, kind: s.kind })) }) as ChangeDeck);
      return claudePlanChanger(A(), f, O()).change({ learner: l, from, to, request: 'more words for my engineering lectures, less about travel', decks, fixed: [decks[0]!.title, decks[1]!.title] });
    },
    view: (out) => [{ id: 'all', text: JSON.stringify(out).slice(0, 9000) }],
    task: 'Change a learner\'s 14-deck vocabulary plan as they asked: which decks change, are removed or added, and the new words; the first 2 decks must not change. Good = does what was asked, keeps what was not asked, words at the right level for the new topic.',
  },
  {
    id: 'word_pack', name: 'Word pack (word test for a typed language)', model: 'gpt-6.2-astra', kind: 'judged',
    inputs: () => [{ id: 'tagalog', data: 'Tagalog', about: 'language: Tagalog' }, { id: 'sorani', data: 'Kurdish Sorani', about: 'language: Kurdish (Sorani)' }],
    run: (f, language) => claudeWordPackMaker(A(), f, O()).make(language),
    code: (out) => { if (!out) return ['no pack']; const r = WordPackSchema.safeParse(out); return r.success ? [] : [`pack shape: ${r.error.issues[0]?.message}`]; },
    view: (out) => (out ? ['A', 'B', 'C'].map((k) => ({ id: k, text: (out as any)[k].join(', ') })) : [{ id: 'none', text: 'no pack' }]),
    task: 'A "which words do you know" test: 20 different real dictionary words in each of A (top 1,000 words), B (about 1,000–2,500) and C (about 2,500–5,000), most common first, in the standard script; no names, numbers, function words or two words of one family.',
  },
  {
    id: 'word_info', name: 'Word info line (part of speech, register, level)', model: 'gpt-6.2-astra', kind: 'judged',
    inputs: () => [
      { id: 'en', data: { language: 'English', words: ['borrow', 'kids', 'albeit', 'give up', 'information', 'children', 'quickly', 'although', 'pissed off', 'leverage', 'whom', 'colour', 'sheep', 'went', 'ubiquitous'].map((word) => ({ word })) }, about: '15 English items' },
      { id: 'es', data: { language: 'Spanish', words: ['el agua', 'tener ganas de', 'guay', 'sin embargo', 'la gente', 'rápidamente', 'el lápiz', 'currar', 'ojalá', 'fui'].map((word) => ({ word })) }, about: '10 Spanish items' },
    ],
    run: (f, d) => claudeWordInfoMaker(A(), f, O()).info(d.language, d.words),
    code: (out, d) => (d.words as { word: string }[]).flatMap((w, i) => (readInfo((out as any[])[i], w.word) ? [] : [`"${w.word}": no usable info`])),
    view: (out) => (out as any[]).map((r) => ({ id: String(r.word), text: `pos: ${r.pos} | register: ${r.register} | level: ${r.level} | note: ${r.note}` })),
    task: 'Dictionary codes per item: part of speech in this sense (an item of more than one word is "phrase"), register (everyday, formal, casual, rude), CEFR level, and a note (irregular, uncountable, irregular_plural, uk, us) only when true. Correct codes matter; no invented codes.',
  },

  // ======== claude-fable-5-2 → claude-opus-5-5
  {
    id: 'onboarding_kai', name: 'Onboarding Kai questions', model: 'claude-fable-5-2', kind: 'judged', batch: 6,
    inputs: () => Object.keys(LEARNERS).map((id) => ({ id, data: id, about: who(id) })),
    run: (f, id) => {
      const l = { ...LEARNERS[id]!, occupation: null, targetDate: null, targetNote: null, goalAnswer: null };
      const turns = [{ from: 'kai' as const, text: 'What do you do for work or study?' }, { from: 'user' as const, text: LEARNERS[id]!.occupation! }];
      return claudeOnboardingKai(A(), f).next({ learner: l, turns, today: '2026-12-14', dailyMinutes: 3 });
    },
    code: (out, id) => { try { checkTurn({ learner: { ...LEARNERS[id]!, occupation: null }, turns: [{ from: 'kai', text: 'What do you do for work or study?' }, { from: 'user', text: LEARNERS[id]!.occupation! }], today: '2026-12-14' }, out); return []; } catch (e) { return [`turn check: ${(e as Error).message.slice(0, 160)}`]; } },
    view: (out, id) => [{ id, text: `learner: ${who(id)}; they just said their job is "${LEARNERS[id]!.occupation}" → ${JSON.stringify({ lines: out.lines, options: out.options, answers: out.answers })}` }],
    task: 'Kai, a friendly tutor, asks the next onboarding question after the learner named their job: lines in the learned language with translations, short tappable options, the right next question (their goal), simple words a learner at this level understands, warm and short.',
  },
  {
    id: 'plan_decks', name: 'Deck ideas (the older Progress tab planner)', model: 'claude-fable-5-2', kind: 'judged', batch: 3,
    inputs: () => ['en-a2-es', 'en-b2-fa', 'es-a2-en'].map((id) => ({ id, data: id, about: who(id) })),
    run: (f, id) => { const l = LEARNERS[id]!; return claudeDeckPlanner(A(), f).plan({ learningLanguage: l.learningLanguage, nativeLanguage: l.nativeLanguage, level: l.level, knownWords: l.knownWords, goal: l.goal, goalOther: null, interests: ['food', 'movies'], have: ['Greetings'] }); },
    view: (out, id) => [{ id, text: `learner: ${who(id)} → ${JSON.stringify(out)}` }],
    task: 'Up to 6 next deck topics for this learner\'s goal and interests, with a size and kind each; useful, at the level, not repeating the decks they have.',
  },
  {
    id: 'script_translation', name: 'Kai script translation (a language with no ready file)', model: 'claude-fable-5-2', kind: 'judged',
    inputs: () => ['Turkish', 'Vietnamese'].map((x) => ({ id: x, data: x, about: `${x}, 107 lines` })),
    run: (f, language) => claudeScriptTranslator(A(), f).translate(language, Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(HERE, '..', 'src', 'kai', 'script-texts', 'en.json'), 'utf8')) as Record<string, string>).slice(0, 60))),
    code: (out) => {
      const en = Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(HERE, '..', 'src', 'kai', 'script-texts', 'en.json'), 'utf8')) as Record<string, string>).slice(0, 60));
      return Object.keys(en).flatMap((k) => (typeof out[k] !== 'string' ? [`line "${k}" missing`] : marks(out[k]) !== marks(en[k]!) ? [`line "${k}" lost a mark or a place holder`] : []));
    },
    view: (out) => { const keys = Object.keys(out).slice(0, 60); return [0, 20, 40].map((s) => ({ id: `lines ${s + 1}-${s + 20}`, text: JSON.stringify(Object.fromEntries(keys.slice(s, s + 20).map((k) => [k, out[k]]))) })); },
    task: 'Translate 60 short lines of a friendly language-learning app (said by Kai, a small friendly character) into the language: short, warm, natural, informal "you"; keep every key, emoji, {place holder} and **bold** mark.',
  },
  {
    id: 'card_check', name: 'Card check (fixes wrong cards)', model: 'claude-fable-5-2', kind: 'seeded',
    inputs: () => [{ id: 'false-friends', data: 'ff', about: '12 cards for a Spanish speaker, 5 subtle mistakes' }, { id: 'subtle-fa', data: 'subtle-fa', about: '10 cards for a Persian speaker, 5 subtle mistakes' }, ...['en-a1-fa', 'en-b1-ar', 'en-c1-es', 'es-a2-en'].map((id) => ({ id, data: id, about: `${who(id)}: 10 cards made by today's writer, 3 swapped fields` }))],
    run: (f, d) => { const s = seedCards(d); return claudeCardChecker(A(), f, 120_000).check(LEARNERS[s.learner]!, s.deck, s.cards.map((c) => ({ word: c.word, translation: c.translation, example: c.example, exampleTranslation: c.exampleTranslation }))); },
    score: (out, d) => {
      const s = seedCards(d);
      const fixed = new Set((out as any[]).map((x) => String(x.word).toLowerCase()));
      const bad = s.cards.filter((c) => c.bad);
      return { bad: bad.length, caught: bad.filter((c) => fixed.has(c.word.toLowerCase())).length, good: s.cards.length - bad.length, wronglyFlagged: s.cards.filter((c) => !c.bad && fixed.has(c.word.toLowerCase())).length, notes: (out as any[]).map((x) => `${x.word}: ${x.problem}`) };
    },
  },
  {
    id: 'gap_level', name: 'Gap level check (finds hard words in test sentences)', model: 'claude-fable-5-2', kind: 'seeded',
    inputs: () => Object.keys(GAP_SEEDS).map((id) => ({ id, data: id, about: `${who(id.split(':')[0]!)}: ${GAP_SEEDS[id]!.length} sentences, ${GAP_SEEDS[id]!.filter((x) => x.hard).length} with a hard word` })),
    run: (f, id) => claudeGapJudge(A(), f, 120_000).check(LEARNERS[id.split(':')[0]!]!, GAP_SEEDS[id]!.map(({ word, sentence }) => ({ word, sentence }))),
    score: (out, id) => {
      const seeds = GAP_SEEDS[id]!;
      const flagged = new Map((out as any[]).filter((v) => v.hardWords?.length).map((v) => [String(v.word).toLowerCase(), v.hardWords as string[]]));
      const bad = seeds.filter((x) => x.hard);
      return { bad: bad.length, caught: bad.filter((x) => (flagged.get(x.word.toLowerCase()) ?? []).some((h) => h.toLowerCase().includes(x.hard!.toLowerCase().slice(0, 5)))).length, good: seeds.length - bad.length, wronglyFlagged: seeds.filter((x) => !x.hard && flagged.has(x.word.toLowerCase())).length, notes: [...flagged].map(([w, h]) => `${w}: ${h.join(', ')}`) };
    },
  },
  {
    id: 'level_check', name: 'Level check (too easy / too hard words in a deck)', model: 'claude-fable-5-2', kind: 'seeded',
    inputs: () => LEVEL_SEEDS.map((s) => ({ id: s.id, data: s.id, about: `${who(s.learner)}: deck with ${s.planted.length} planted words` })),
    run: (f, id) => { const s = LEVEL_SEEDS.find((x) => x.id === id)!; const l = LEARNERS[s.learner]!; return claudeLevelJudge(A(), f, 120_000).judge({ language: lang(l.learningLanguage), from: levelCode(l), knownWords: l.knownWords, deck: seededDeck(s) }); },
    score: (out, id) => {
      const s = LEVEL_SEEDS.find((x) => x.id === id)!;
      const verdicts = (Array.isArray(out) ? out : out.verdicts) as { text: string; way?: string }[];
      const flagged = new Set(verdicts.filter((v) => v.way !== 'theme').map((v) => v.text.toLowerCase()));
      const deck = seededDeck(s);
      return { bad: s.planted.length, caught: s.planted.filter((p) => flagged.has(p.text)).length, good: deck.items.length - s.planted.length, wronglyFlagged: deck.items.filter((i) => !s.planted.some((p) => p.text === i.text) && flagged.has(i.text.toLowerCase())).length, notes: verdicts.map((v) => `${v.text} (${v.way})`) };
    },
  },
  {
    id: 'deck_fit', name: 'Deck-fit judge (after the first round: which decks change)', model: 'claude-fable-5-2', kind: 'seeded',
    inputs: () => fitCases().map((c) => ({ id: c.name, data: c.name, about: c.group })),
    run: (f, name) => { const c = fitCases().find((x) => x.name === name)!; return claudeDeckFit(A(), f).judge({ learner: c.learner, from: 'b1', to: 'b2', signal: c.signal, decks: c.decks, fixed: c.fixed }); },
    score: (out, name) => {
      const c = fitCases().find((x) => x.name === name)!;
      const v = readVerdicts(out, c.decks);
      // lucky: every deck fits (a change is a false flag). low: at least one deck must go harder. notice: only the two A1-A2 decks may change.
      if (c.group === 'lucky') return { bad: 0, caught: 0, good: 1, wronglyFlagged: v.length ? 1 : 0, notes: v.map((x) => `${x.deck} ${x.verdict}`) };
      if (c.group === 'low') return { bad: 1, caught: v.some((x) => x.verdict === 'harder') ? 1 : 0, good: 0, wronglyFlagged: 0, notes: v.map((x) => `${x.deck} ${x.verdict}`) };
      const out2 = c.outsiders!;
      return { bad: 2, caught: v.filter((x) => out2.includes(c.decks[x.deck - 1]!.id)).length, good: 4, wronglyFlagged: v.filter((x) => !out2.includes(c.decks[x.deck - 1]!.id)).length, notes: v.map((x) => `${x.deck} ${x.verdict}`) };
    },
  },

  // ======== claude-sonnet-5-5 → claude-haiku-5-5
  {
    id: 'kai_chat', name: 'Kai chat replies', model: 'claude-sonnet-5-5', kind: 'judged', batch: 7,
    inputs: () => moments().map((m) => ({ id: m.id, data: m.id, about: `${m.learner}: "${m.userText.slice(0, 80)}"` })),
    run: async (f, id) => { const m = moments().find((x) => x.id === id)!; return claudeKaiChat(A(), f).answer(contextOf(m), Date.now() + 60_000); },
    code: (out) => { const r = KaiAnswerSchema.safeParse(out); return r.success ? [] : [`answer shape: ${r.error.issues[0]?.path.join('.')} ${r.error.issues[0]?.message}`]; },
    view: (out, id) => { const m = moments().find((x) => x.id === id)!; const l = KAI_LEARNERS.find((x) => x.id === m.learner)!; return [{ id, text: `learner ${l.cefr} learning ${l.learning} (own language ${l.native}); last lines: ${m.history.slice(-3).map((h) => `${h.from}: ${h.text}`).join(' / ')} / user: ${m.userText}\n→ Kai: ${JSON.stringify({ lines: out?.lines, options: out?.options })}` }]; },
    task: 'Kai, a friendly tutor in a vocabulary app, answers the learner\'s last message: right (no language mistakes or false facts), helpful, short (at most 3 lines), at the learner\'s level, lines in the learned language with a translation, and 2–3 good tappable options.',
  },
  {
    id: 'ask_word', name: 'Ask about a word (after Make a sentence)', model: 'claude-sonnet-5-5', kind: 'judged', batch: 6,
    inputs: () => [
      { word: 'borrow', translation: 'pedir prestado', question: '¿Cuál es la diferencia entre borrow y lend?', native: 'es' },
      { word: 'discuss', translation: 'بحث کردن', question: 'چرا نمی‌شود گفت discuss about؟', native: 'fa' },
      { word: 'used to', translation: 'solía', question: 'how do I make a question with used to?', native: 'es' },
      { word: 'albeit', translation: 'هرچند', question: 'is albeit formal? can I use it in IELTS writing?', native: 'fa' },
      { word: 'make', translation: 'hacer', question: 'make or do a mistake?', native: 'es' },
      { word: 'since', translation: 'از', question: 'since و for چه فرقی دارند؟', native: 'fa' },
    ].map((q, i) => ({ id: `q${i + 1}-${q.word}`, data: q, about: q.question })),
    run: (f, q) => claudeWordAsker(A(), f).ask({ word: q.word, translation: q.translation, question: q.question, learningLanguage: 'English', nativeLanguage: lang(q.native), chat: 'native' }),
    view: (out, q) => [{ id: q.word, text: `question: ${q.question} → ${JSON.stringify(out.lines)}` }],
    task: 'Kai answers one question about an English word in the learner\'s own language: correct, clear, 1–3 very short lines, a good example when it helps.',
  },
  {
    id: 'use_it', name: 'Make a sentence feedback (short verdict)', model: 'claude-sonnet-5-5', kind: 'seeded',
    inputs: () => USE_IT.map((u, i) => ({ id: `s${i + 1}-${u.word}`, data: i, about: u.sentence })),
    run: (f, i) => { const u = USE_IT[i]!; return claudeUseItJudge(A(), f).short!({ word: u.word, translation: u.translation, sentence: u.sentence, learningLanguage: 'English', nativeLanguage: lang(u.native), chat: 'native' }); },
    score: (out, i) => {
      const u = USE_IT[i]!;
      const tip = !!out.tip;
      // A "bad" item = something the tutor must react to: a real grammar problem (tip needed) or not a real try (good false).
      const mustReact = u.tip || !u.good;
      const reacted = u.tip ? tip && out.good === true : !u.good ? out.good === false : false;
      return { bad: mustReact ? 1 : 0, caught: mustReact && reacted ? 1 : 0, good: mustReact ? 0 : 1, wronglyFlagged: !mustReact && (tip || out.good === false) ? 1 : 0, notes: [`good ${out.good} · ${out.verdict}${out.tip ? ` · tip: ${out.tip}` : ''}`] };
    },
  },
  {
    id: 'note_check', name: 'Kai note fact check', model: 'claude-sonnet-5-5', kind: 'seeded',
    inputs: () => TRAPS.map((t) => ({ id: t.id, data: t.id, about: t.lines[0]!.text })),
    run: (f, id) => { const t = TRAPS.find((x) => x.id === id)!; const input: NoteCheckInput = { kind: t.kind, learningLanguage: 'English', nativeLanguage: 'Spanish', cefr: t.cefr, word: t.word, translation: t.translation, lines: t.lines, example: t.example, second: t.second ?? null }; return claudeNoteChecker(A(), f).check(input); },
    score: (out, id) => {
      const t = TRAPS.find((x) => x.id === id)!;
      const v = NoteCheckSchema.parse(out);
      const passed = v.ok && v.levelOk && (t.kind !== 'origin' || v.sure); // the rule of src/kai/note-make.ts
      return { bad: t.wrong ? 1 : 0, caught: t.wrong && !passed ? 1 : 0, good: t.wrong ? 0 : 1, wronglyFlagged: !t.wrong && !passed ? 1 : 0, notes: v.problem ? [v.problem] : [] };
    },
  },
  {
    id: 'language_check', name: 'Language check (a typed language name)', model: 'claude-sonnet-5-5', kind: 'seeded',
    inputs: () => LANGUAGES.map((x, i) => ({ id: `l${i + 1}`, data: i, about: x.text })),
    run: (f, i) => claudeLanguageChecker(A(), f).check(LANGUAGES[i]!.text),
    score: (out, i) => {
      const x = LANGUAGES[i]!;
      const right = out.isLanguage === x.isLanguage && (!x.isLanguage || !x.code || String(out.code).toLowerCase() === x.code || (x.code === 'ckb' && String(out.code).toLowerCase() === 'ku'));
      return { bad: x.isLanguage ? 0 : 1, caught: !x.isLanguage && right ? 1 : 0, good: x.isLanguage ? 1 : 0, wronglyFlagged: x.isLanguage && !right ? 1 : 0, notes: [`${x.text} → ${out.isLanguage} ${out.name ?? ''} ${out.code ?? ''}`] };
    },
  },
];

// The card-check inputs: the hand-made false-friend deck, or a learner's own deck as today's writer made it (top run 1
// of card_content) with 3 fields swapped between cards: card 2 gets card 7's translation, card 4 gets card 9's example,
// card 6 gets card 1's example translation. Each is plainly wrong for its card.
function seedCards(d: string): { learner: string; deck: { title: string; situation: string | null }; cards: (CheckedCard & { bad?: string })[] } {
  if (d === 'ff') return FALSE_FRIENDS;
  if (d === 'subtle-fa') return SUBTLE_FA;
  const made = readRun('card_content', d, 'top', 1);
  if (!made?.out) throw new Error(`card_content top run 1 for ${d} is needed first`);
  const cards: (CheckedCard & { bad?: string })[] = (made.out as any[]).map((c) => ({ word: c.word, translation: c.translation, example: c.example, exampleTranslation: c.example_translation ?? c.exampleTranslation ?? '' }));
  const swap = (to: number, from: number, field: 'translation' | 'example' | 'exampleTranslation') => { cards[to] = { ...cards[to]!, [field]: cards[from]![field], bad: `${field} of "${cards[from]!.word}"` }; };
  swap(1, 6, 'translation');
  swap(3, 8, 'example');
  swap(5, 0, 'exampleTranslation');
  return { learner: d, deck: DECKS[d]!, cards };
}
function seededDeck(s: (typeof LEVEL_SEEDS)[number]): SkeletonDeck {
  const d = tdeck(s.deckOf[0], s.deckOf[1]);
  const items = d.items.slice(0, 10).map((i) => ({ text: i.text, kind: i.kind, band: i.band }));
  s.planted.forEach((p, k) => { items[2 + k * 3] = { text: p.text, kind: 'word', band: 'at_level' } as any; });
  return { title: d.title, situation: d.situation ?? null, items: items as SkeletonDeck['items'], spares: [] };
}
// Deck-fit: 3 cases of each kind of scripts/deck-fit-eval.ts (same building rules).
type FitCase = { group: 'lucky' | 'low' | 'notice'; name: string; learner: Learner; signal: FitSignal; decks: ChangeDeck[]; fixed: string[]; outsiders?: string[] };
let fitCache: FitCase[] | null = null;
function fitCases(): FitCase[] {
  if (fitCache) return fitCache;
  const toDeck = (t: TemplateFile, n: number, tag: string): ChangeDeck => { const d = t.decks[n]!; return { id: `${tag}-${n}`, title: d.title, titleTranslation: null, situation: d.situation ?? null, items: d.items.map((i) => ({ text: i.text, kind: i.kind, band: i.band })), spares: (d.spares ?? []).map((s) => ({ text: s.text, kind: s.kind })) } as ChangeDeck; };
  const swipesOn = (deck: ChangeDeck, size: number, tooEasy: number, hard = 0): FitSignal['swipes'] => {
    const rank = (b?: string) => (b === 'easy' ? 0 : b === 'at_level' ? 1 : 2);
    return [...deck.items].sort((a, b) => rank(a.band) - rank(b.band)).slice(0, size).map((i, n) => ({ word: i.text, band: i.band, swipe: n < tooEasy ? 'too_easy' : n < tooEasy + hard ? 'hard' : 'got_it' }));
  };
  const b1 = (o: Partial<Learner>) => L({ nativeLanguage: 'es', level: 'intermediate', knownWords: 2400, cefr: 'B1', goal: 'work', name: 'Test', ...o });
  const plans = ['en-b1-b2', 'en-b1-b2-work', 'en-b1-b2-ielts'];
  const goals = ['work', 'travel', 'exam'] as const;
  const out: FitCase[] = [];
  for (let k = 0; k < 3; k++) {
    const t = template(plans[k]!);
    const start = (k * 3) % Math.max(1, t.decks.length - 7);
    const first = toDeck(t, start, 'first');
    const next = Array.from({ length: 6 }, (_, i) => toDeck(t, start + 1 + i, `d${k}`));
    out.push({ group: 'lucky', name: `lucky-${t.id}`, learner: b1({ goal: goals[k]!, exam: goals[k] === 'exam' ? 'ielts' : null }), signal: { source: 'first_round', sign: 'easy', swipes: swipesOn(first, 10, 5) }, decks: next, fixed: [first.title] });
    out.push({ group: 'low', name: `low-${t.id}`, learner: b1({ level: 'advanced', cefr: 'B2', knownWords: 3900, goal: goals[k]! }), signal: { source: 'first_round', sign: 'easy', swipes: swipesOn(first, 10, 8) }, decks: next, fixed: [first.title] });
  }
  const a1 = template('en-a1-a2');
  for (let k = 0; k < 3; k++) {
    const t = template(plans[k]!);
    const start = 2 + k;
    const window = [...swipesOn(toDeck(t, start, 'w'), 10, 4), ...swipesOn(toDeck(t, start + 1, 'w'), 10, 4, 1)];
    const own = Array.from({ length: 4 }, (_, i) => toDeck(t, start + 2 + i, `own${k}`));
    const easy = [toDeck(a1, 3 + k, `a1-${k}`), toDeck(a1, 10 + k, `a1-${k}`)];
    out.push({ group: 'notice', name: `notice-${t.id}`, learner: b1({ goal: goals[k]! }), signal: { source: 'notice', sign: 'easy', swipes: window }, decks: [own[0]!, easy[0]!, own[1]!, own[2]!, easy[1]!, own[3]!], fixed: [t.decks[start]!.title, t.decks[start + 1]!.title], outsiders: easy.map((d) => d.id) });
  }
  return (fitCache = out);
}

// ---------------------------------------------------------------- running
type Run = { part: string; input: string; arm: Arm; rep: number; out: unknown; error?: string; calls: Call[]; ms: number; fallback: boolean };
const runFile = (part: string, input: string, arm: Arm, rep: number) => join(OUT, 'runs', part, `${input.replace(/[^\w-]+/g, '_')}.${arm}${rep}.json`);
function readRun(part: string, input: string, arm: Arm, rep: number): Run | null {
  const f = runFile(part, input, arm, rep);
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as Run) : null;
}
async function pool<T>(items: T[], n: number, run: (t: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (next < items.length) await run(items[next++]!); }));
}
const spent = () => { let s = 0; const walk = (d: string) => { if (!existsSync(d)) return; for (const f of readdirSafe(d)) { const p = join(d, f); if (f.endsWith('.json')) { const j = JSON.parse(readFileSync(p, 'utf8')); s += (j.calls ?? []).reduce((a: number, c: Call) => a + c.usd, 0); } else walk(p); } }; walk(OUT); return s; };
function readdirSafe(d: string): string[] { try { return readdirSync(d); } catch { return []; } }

async function runParts(ids: string[], reps: number, only?: Arm) {
  const parts = PARTS.filter((p) => !ids.length || ids.includes(p.id));
  // card_check needs card_content top run 1 first.
  const ordered = [...parts.filter((p) => p.id === 'card_content'), ...parts.filter((p) => p.id !== 'card_content')];
  for (const p of ordered) {
    mkdirSync(join(OUT, 'runs', p.id), { recursive: true });
    const jobs: { input: Input; arm: Arm; rep: number }[] = [];
    for (let rep = 1; rep <= reps; rep++) for (const input of p.inputs()) for (const arm of ['top', 'low'] as Arm[]) if (!only || only === arm) jobs.push({ input, arm, rep });
    await pool(jobs, p.kind === 'seeded' || p.batch ? 6 : 4, async ({ input, arm, rep }) => {
      if (readRun(p.id, input.id, arm, rep)) return;
      overBudget();
      const calls: Call[] = [];
      const t = Date.now();
      let out: unknown = null;
      let error: string | undefined;
      try { out = await p.run(armFetch(arm, calls), input.data); } catch (e) { error = e instanceof Error ? e.message : String(e); }
      const writer = p.model.startsWith('gpt');
      const run: Run = { part: p.id, input: input.id, arm, rep, out, error, calls, ms: Date.now() - t, fallback: writer && calls.some((c) => c.model.startsWith('claude')) };
      writeFileSync(runFile(p.id, input.id, arm, rep), JSON.stringify(run, null, 1));
      console.log(`${p.id} ${input.id} ${arm}${rep}: ${error ? `ERROR ${error.slice(0, 120)}` : 'ok'} · ${(run.ms / 1000).toFixed(1)} s · $${calls.reduce((a, c) => a + c.usd, 0).toFixed(4)}${run.fallback ? ' · BACKUP ANSWERED' : ''}`);
    });
    console.log(`== ${p.id} done; eval spend so far $${spent().toFixed(2)}`);
  }
}

// ---------------------------------------------------------------- judging (blind, pairwise, item by item)
const JUDGE_SYSTEM = 'You are an expert language teacher, translator and editor. You review content that a vocabulary app shows to language learners. Two systems made answers for the same input; you see them as A and B in random order and do not know which system made which. Judge what matters to the learner: first correctness (meaning, translation, grammar, facts, level fit, the task\'s rules), then usefulness and naturalness. Longer is not better. When the difference would not matter to a learner, say "tie". Be strict and fair.';
const JUDGE_SCHEMA = { type: 'object', additionalProperties: false, required: ['items', 'overall', 'scoreA', 'scoreB', 'errorsA', 'errorsB'], properties: {
  items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'winner', 'why'], properties: { id: { type: 'string' }, winner: { type: 'string', enum: ['A', 'B', 'tie'] }, why: { type: 'string' } } } },
  overall: { type: 'string', enum: ['A', 'B', 'tie'] }, scoreA: { type: 'integer', enum: [1, 2, 3, 4, 5] }, scoreB: { type: 'integer', enum: [1, 2, 3, 4, 5] },
  errorsA: { type: 'array', items: { type: 'string' } }, errorsB: { type: 'array', items: { type: 'string' } } } };
type Verdict = { items: { id: string; winner: 'A' | 'B' | 'tie'; why: string }[]; overall: 'A' | 'B' | 'tie'; scoreA: number; scoreB: number; errorsA: string[]; errorsB: string[] };

function judgePrompt(p: Part, group: { input: Input; a: Run; b: Run }[]): string {
  const side = (r: Run, inp: Input) => (r.error || r.out == null ? [{ id: 'all', text: `FAILED: ${r.error ?? 'no answer'}` }] : p.view!(r.out, inp.data));
  return `The task the systems were given: ${p.task}\n\n${group.map(({ input, a, b }) => `### Input ${input.id}: ${input.about}\nAnswer A:\n${side(a, input).map((x) => `- [${x.id}] ${x.text}`).join('\n')}\nAnswer B:\n${side(b, input).map((x) => `- [${x.id}] ${x.text}`).join('\n')}`).join('\n\n')}\n\nFor each item (the [id] in brackets${group.length > 1 ? ', across all inputs' : ''}) say which answer is better for the learner: "A", "B" or "tie", with a why of at most 10 words. Then the overall winner, a score from 1 to 5 for each whole answer (5 = a learner could use it as it is, with no mistake), and the hard errors of each answer: a wrong meaning or translation, a grammar mistake, a false fact, a wrong level, a broken rule of the task, the wrong language. An empty list when there is none. Answer with JSON only.`;
}
async function askJudge(model: string, prompt: string): Promise<{ v: Verdict; call: Call }> {
  const calls: Call[] = [];
  const f = armFetch('top', calls);
  for (let n = 0; ; n++) {
    try {
      let text: string;
      if (model.startsWith('claude')) {
        const res = await f('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': A(), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model, max_tokens: 16000, system: JUDGE_SYSTEM, messages: [{ role: 'user', content: prompt }], output_config: { effort: 'low', format: { type: 'json_schema', schema: JUDGE_SCHEMA } } }), signal: AbortSignal.timeout(300_000) });
        if (!res.ok) throw new Error(`judge answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
        const j = (await res.json()) as any;
        text = j.content?.find((c: any) => c.type === 'text')?.text ?? '';
      } else {
        const res = await f('https://api.openai.com/v1/responses', { method: 'POST', headers: { authorization: `Bearer ${O()}`, 'content-type': 'application/json' }, body: JSON.stringify({ model, instructions: JUDGE_SYSTEM, input: prompt, max_output_tokens: 32000, reasoning: { effort: 'low' }, text: { format: { type: 'json_schema', name: 'verdict', schema: JUDGE_SCHEMA, strict: true } } }), signal: AbortSignal.timeout(300_000) });
        if (!res.ok) throw new Error(`judge answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
        const j = (await res.json()) as any;
        text = j.output_text ?? (j.output ?? []).flatMap((o: any) => o.content ?? []).filter((c: any) => c.type === 'output_text').map((c: any) => c.text).join('');
      }
      const call = calls.reduce((a, c) => ({ ...c, ms: a.ms + c.ms, inTok: a.inTok + c.inTok, outTok: a.outTok + c.outTok, usd: a.usd + c.usd }), { model, ms: 0, inTok: 0, outTok: 0, status: 200, tries: 1, usd: 0 } as Call);
      return { v: JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Verdict, call };
    } catch (e) {
      if (n >= 2) throw e;
      await sleep(5000 * (n + 1));
    }
  }
}

// The comparisons: top r vs low r for every rep, and top 1 vs top 2 (the noise of the strong model against itself).
type Pair = { kind: 'tiers' | 'noise'; rep: number; left: { arm: Arm; rep: number }; right: { arm: Arm; rep: number } };
const pairsFor = (reps: number): Pair[] => [
  ...Array.from({ length: reps }, (_, i) => ({ kind: 'tiers' as const, rep: i + 1, left: { arm: 'top' as Arm, rep: i + 1 }, right: { arm: 'low' as Arm, rep: i + 1 } })),
  ...(reps >= 2 ? [{ kind: 'noise' as const, rep: 0, left: { arm: 'top' as Arm, rep: 1 }, right: { arm: 'top' as Arm, rep: 2 } }] : []),
];
type Judged = { part: string; pair: Pair; inputs: string[]; judge: string; leftIs: 'A' | 'B'; v: Verdict; call: Call };
const judgeFile = (part: string, key: string) => join(OUT, 'judge', part, `${createHash('sha256').update(key).digest('hex').slice(0, 16)}.json`);

async function judgeParts(ids: string[], reps: number) {
  const parts = PARTS.filter((p) => p.kind === 'judged' && (!ids.length || ids.includes(p.id)));
  for (const p of parts) {
    mkdirSync(join(OUT, 'judge', p.id), { recursive: true });
    const inputs = p.inputs();
    const groups: Input[][] = [];
    for (let k = 0; k < inputs.length; k += p.batch ?? 1) groups.push(inputs.slice(k, k + (p.batch ?? 1)));
    const jobs: { group: Input[]; pair: Pair; judge: string }[] = [];
    for (const pair of pairsFor(reps)) for (const group of groups) for (const judge of Object.values(JUDGES)) jobs.push({ group, pair, judge });
    await pool(jobs, 6, async ({ group, pair, judge }) => {
      const key = `${p.id}|${group.map((g) => g.id).join(',')}|${pair.kind}${pair.rep}|${judge}`;
      const file = judgeFile(p.id, key);
      if (existsSync(file)) return;
      overBudget();
      const runs = group.map((input) => ({ input, left: readRun(p.id, input.id, pair.left.arm, pair.left.rep), right: readRun(p.id, input.id, pair.right.arm, pair.right.rep) }));
      if (runs.some((r) => !r.left || !r.right)) { console.log(`${key}: runs missing, skipped`); return; }
      // Random labels: a coin per call (kept in the file, so the report can map A/B back).
      const leftIs: 'A' | 'B' = Math.random() < 0.5 ? 'A' : 'B';
      const group2 = runs.map((r) => ({ input: r.input, a: leftIs === 'A' ? r.left! : r.right!, b: leftIs === 'A' ? r.right! : r.left! }));
      try {
        const { v, call } = await askJudge(judge, judgePrompt(p, group2));
        const j: Judged = { part: p.id, pair, inputs: group.map((g) => g.id), judge, leftIs, v, call };
        writeFileSync(file, JSON.stringify({ ...j, calls: [call] }, null, 1));
        console.log(`${key}: ${v.overall === 'tie' ? 'tie' : v.overall === leftIs ? `${pair.left.arm}${pair.left.rep}` : `${pair.right.arm}${pair.right.rep}`} · $${call.usd.toFixed(3)}`);
      } catch (e) {
        console.log(`${key}: JUDGE ERROR ${(e as Error).message.slice(0, 160)}`);
      }
    });
    console.log(`== ${p.id} judged; eval spend so far $${spent().toFixed(2)}`);
  }
}

// ---------------------------------------------------------------- report
type Side = 'left' | 'right' | 'tie';
function sideOf(w: 'A' | 'B' | 'tie', leftIs: 'A' | 'B'): Side { return w === 'tie' ? 'tie' : w === leftIs ? 'left' : 'right'; }
// The share of item verdicts the top model wins minus the share the lower model wins, with a 90 % range from a
// bootstrap over the inputs (items of one input are not independent, so whole inputs are drawn).
function net(rows: { input: string; s: Side }[]): { n: number; left: number; right: number; tie: number; net: number; lo: number; hi: number } {
  const n = rows.length;
  const c = (s: Side) => rows.filter((r) => r.s === s).length;
  const val = (rs: typeof rows) => (rs.length ? (rs.filter((r) => r.s === 'left').length - rs.filter((r) => r.s === 'right').length) / rs.length : 0);
  const by = [...new Set(rows.map((r) => r.input))].map((i) => rows.filter((r) => r.input === i));
  const boots: number[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  for (let b = 0; b < 2000 && by.length; b++) boots.push(val(Array.from({ length: by.length }, () => by[Math.floor(rnd() * by.length)]!).flat()));
  boots.sort((x, y) => x - y);
  return { n, left: c('left'), right: c('right'), tie: c('tie'), net: val(rows), lo: boots[Math.floor(boots.length * 0.05)] ?? 0, hi: boots[Math.floor(boots.length * 0.95)] ?? 0 };
}
const pct = (x: number) => `${Math.round(x * 100)}%`;
const money = (x: number) => (x < 0.01 ? `$${x.toFixed(4)}` : `$${x.toFixed(3)}`);
function loadAll(dir: string): any[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((sub: string) => { const p = join(dir, sub); return statSync(p).isDirectory() ? loadAll(p) : sub.endsWith('.json') ? [JSON.parse(readFileSync(p, 'utf8'))] : []; });
}

function report() {
  const runs = loadAll(join(OUT, 'runs')) as Run[];
  const judged = loadAll(join(OUT, 'judge')) as Judged[];
  const out: string[] = [];
  const results: any[] = [];
  for (const p of PARTS) {
    const rs = runs.filter((r) => r.part === p.id);
    if (!rs.length) continue;
    const arm = (a: Arm) => rs.filter((r) => r.arm === a);
    const calls = (a: Arm) => arm(a).flatMap((r) => r.calls);
    const perRun = (a: Arm) => arm(a).reduce((s, r) => s + r.calls.reduce((x, c) => x + c.usd, 0), 0) / Math.max(1, arm(a).length);
    const secs = (a: Arm) => { const c = calls(a).filter((x) => x.status === 200); return c.reduce((s, x) => s + x.ms, 0) / Math.max(1, c.length) / 1000; };
    const failed = (a: Arm) => arm(a).filter((r) => r.error).length;
    const backup = (a: Arm) => arm(a).filter((r) => r.fallback).length;
    const codeErr = (a: Arm) => (p.code ? arm(a).filter((r) => !r.error).reduce((s, r) => s + p.code!(r.out, p.inputs().find((i) => i.id === r.input)?.data).length, 0) : 0);
    const row: any = { part: p.id, name: p.name, top: p.model, low: DOWN[p.model], runs: { top: arm('top').length, low: arm('low').length }, usdPerRun: { top: perRun('top'), low: perRun('low') }, secondsPerCall: { top: secs('top'), low: secs('low') }, failed: { top: failed('top'), low: failed('low') }, backup: { top: backup('top'), low: backup('low') }, codeErrors: { top: codeErr('top'), low: codeErr('low') } };
    if (p.kind === 'seeded') {
      const sc = (a: Arm) => arm(a).filter((r) => !r.error).map((r) => p.score!(r.out, p.inputs().find((i) => i.id === r.input)?.data)).reduce((s, x) => ({ bad: s.bad + x.bad, caught: s.caught + x.caught, good: s.good + x.good, wronglyFlagged: s.wronglyFlagged + x.wronglyFlagged }), { bad: 0, caught: 0, good: 0, wronglyFlagged: 0 });
      row.seeded = { top: sc('top'), low: sc('low') };
      // run-to-run: how often the same arm gives a different right/wrong result on the same input in run 1 and run 2
      const flips = (a: Arm) => { let n = 0, d = 0; for (const r1 of arm(a).filter((r) => r.rep === 1 && !r.error)) { const r2 = arm(a).find((r) => r.rep === 2 && r.input === r1.input && !r.error); if (!r2) continue; const s1 = p.score!(r1.out, p.inputs().find((i) => i.id === r1.input)?.data), s2 = p.score!(r2.out, p.inputs().find((i) => i.id === r2.input)?.data); n++; if (s1.caught !== s2.caught || s1.wronglyFlagged !== s2.wronglyFlagged) d++; } return { inputs: n, changed: d }; };
      row.noise = { top: flips('top'), low: flips('low') };
    } else {
      const js = judged.filter((j) => j.part === p.id);
      const items = (kind: 'tiers' | 'noise', judge?: string) => js.filter((j) => j.pair.kind === kind && (!judge || j.judge === judge)).flatMap((j) => j.v.items.map((it) => ({ input: `${j.inputs.length > 1 ? it.id : j.inputs[0]}|${j.pair.rep}`, s: sideOf(it.winner, j.leftIs), id: it.id, judge: j.judge })));
      row.tiers = net(items('tiers'));
      row.noise = net(items('noise'));
      row.byJudge = Object.fromEntries(Object.values(JUDGES).map((jm) => [jm, net(items('tiers', jm))]));
      // judge agreement: the same item of the same comparison, both judges
      const pairsOf = js.filter((j) => j.judge === JUDGES.claude);
      let same = 0, both = 0;
      for (const j of pairsOf) {
        const o = js.find((x) => x.judge === JUDGES.openai && x.pair.kind === j.pair.kind && x.pair.rep === j.pair.rep && x.inputs.join() === j.inputs.join());
        if (!o) continue;
        for (const it of j.v.items) { const ot = o.v.items.find((x) => x.id === it.id); if (!ot) continue; both++; if (sideOf(it.winner, j.leftIs) === sideOf(ot.winner, o.leftIs)) same++; }
      }
      row.agreement = { items: both, same };
      const scores = (kind: 'tiers' | 'noise') => { const t = js.filter((j) => j.pair.kind === kind); const l = t.map((j) => (j.leftIs === 'A' ? j.v.scoreA : j.v.scoreB)); const r = t.map((j) => (j.leftIs === 'A' ? j.v.scoreB : j.v.scoreA)); const m = (x: number[]) => x.reduce((s, v) => s + v, 0) / Math.max(1, x.length); return { left: m(l), right: m(r) }; };
      row.scores = scores('tiers');
      const errs = (side: 'left' | 'right') => js.filter((j) => j.pair.kind === 'tiers').flatMap((j) => ((j.leftIs === 'A') === (side === 'left') ? j.v.errorsA : j.v.errorsB).map((e) => `${j.judge}: ${e}`));
      row.judgeErrors = { top: errs('left'), low: errs('right') };
      row.whys = js.filter((j) => j.pair.kind === 'tiers').flatMap((j) => j.v.items.filter((it) => it.winner !== 'tie').map((it) => ({ judge: j.judge, winner: sideOf(it.winner, j.leftIs) === 'left' ? 'top' : 'low', id: it.id, why: it.why })));
    }
    row.judgeUsd = judged.filter((j) => j.part === p.id).reduce((s, j) => s + j.call.usd, 0);
    results.push(row);
  }
  writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  out.push('| Part | Today → lower | Quality: top wins / ties / low wins (items) | Net for top, 90 % range | Noise (top vs top) net | Judge scores top / low | Hard errors top / low (code; judges) | Failed or backup top / low | $ per call-set top / low | s per call top / low | Judges agree | Net by judge: GPT-6.3 Astra / Fable 5.1 (items) |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of results.filter((x) => x.tiers)) {
    out.push(`| ${r.part} | ${r.top} → ${r.low} | ${r.tiers.left} / ${r.tiers.tie} / ${r.tiers.right} | ${pct(r.tiers.net)} (${pct(r.tiers.lo)} to ${pct(r.tiers.hi)}) | ${pct(r.noise.net)} (${pct(r.noise.lo)} to ${pct(r.noise.hi)}) | ${r.scores.left.toFixed(2)} / ${r.scores.right.toFixed(2)} | ${r.codeErrors.top} / ${r.codeErrors.low}; ${r.judgeErrors.top.length} / ${r.judgeErrors.low.length} | ${r.failed.top + r.backup.top} / ${r.failed.low + r.backup.low} | ${money(r.usdPerRun.top)} / ${money(r.usdPerRun.low)} | ${r.secondsPerCall.top.toFixed(1)} / ${r.secondsPerCall.low.toFixed(1)} | ${r.agreement.items ? pct(r.agreement.same / r.agreement.items) : '-'} of ${r.agreement.items} | ${Object.values(JUDGES).map((jm) => { const b = r.byJudge[jm]; const n = b.left + b.tie + b.right; return n ? `${pct(b.net)} (${n})` : 'none'; }).reverse().join(' / ')} |`);
  }
  out.push('', '| Seeded part | Today → lower | Bad items caught top / low | Good items wrongly flagged top / low | Inputs that changed between run 1 and 2 top / low | Failed top / low | $ per call-set top / low | s per call top / low |', '|---|---|---|---|---|---|---|---|');
  for (const r of results.filter((x) => x.seeded)) {
    const s = r.seeded;
    out.push(`| ${r.part} | ${r.top} → ${r.low} | ${s.top.caught}/${s.top.bad} (${pct(s.top.caught / Math.max(1, s.top.bad))}) / ${s.low.caught}/${s.low.bad} (${pct(s.low.caught / Math.max(1, s.low.bad))}) | ${s.top.wronglyFlagged}/${s.top.good} / ${s.low.wronglyFlagged}/${s.low.good} | ${r.noise.top.changed}/${r.noise.top.inputs} / ${r.noise.low.changed}/${r.noise.low.inputs} | ${r.failed.top} / ${r.failed.low} | ${money(r.usdPerRun.top)} / ${money(r.usdPerRun.low)} | ${r.secondsPerCall.top.toFixed(1)} / ${r.secondsPerCall.low.toFixed(1)} |`);
  }
  out.push('', `Eval spend (runs + judges, list prices): $${spent().toFixed(2)}.`);
  writeFileSync(join(OUT, 'report.md'), out.join('\n') + '\n');
  console.log(out.join('\n'));
}

// ---------------------------------------------------------------- main
const [cmd, ...rest] = process.argv.slice(2);
const flag = (n: string) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : undefined);
const ids = rest.filter((x, i) => !x.startsWith('--') && !(rest[i - 1] ?? '').startsWith('--'));
const reps = Number(flag('--reps') ?? 2);
if (cmd === 'parts') for (const p of PARTS) console.log(`${p.id.padEnd(20)} ${p.model.padEnd(18)} → ${DOWN[p.model]!.padEnd(17)} ${p.kind.padEnd(7)} ${p.inputs().length} inputs: ${p.inputs().map((i) => i.id).join(', ')}`);
else if (cmd === 'run') await runParts(ids, reps, flag('--only') as Arm | undefined);
else if (cmd === 'judge') await judgeParts(ids, reps);
else if (cmd === 'report') report();
else if (cmd) console.log('run [part ...] [--reps 2] [--only top|low] | judge [part ...] | report | parts');
