import { existsSync, readFileSync } from 'node:fs';

import { listedLanguage } from '../onboarding/languages.js';

// Kai's fixed lines in the V2 onboarding chat (O10 to O10f; Kai's questions are written per learner, src/kai/onboarding.ts) and in the Use it chat (the `useIt…` keys and its three tap
// answers), in English, by key. The app has the same English copy built
// in (apps/mobile/src/onboarding/kai-script.ts); other languages are translated from this one and kept.
// {name}, {language} and {word} are place holders. **word** = bold.
const LINES = {
  hi: 'Hi! I’m Kai 👋',
  askName: 'I’ll help you learn **{language}** words. What’s your name?',
  niceToMeet: 'Nice to meet you, **{name}**! 🌱',
  askJob: 'What do you **do**? Your job, or what you study 💼',
  askGoal: 'What do you want to reach in the next **3 to 6 months**? 🎯',
  askFirst: 'What do you want to learn **first**? ✏️',
  makingPlan: 'Perfect. I’m making your **plan** now… ✨',
  planReady: 'Done, **{name}**! 🎉 I designed a plan for you.',
  planReadyNoName: 'Done! 🎉 I designed a plan for you.',
  planFailed: 'I could not make your plan this time 😔 Your answers are safe. Tap **Try again**.',
  backName: 'So, what’s your name? 😊',
  useItIntro: 'Time to use a word! ✍️',
  useItWrite: 'Write one sentence with **{word}**. I’ll check it for you.',
  useItChecking: 'Checking… 👀',
  useItThinking: 'Thinking… 💭',
  useItCheckFailed: 'I could not check that. Try again.',
  useItAskFailed: 'I could not answer that. Try again.',
  replyExample: 'Show me an example',
  replySkip: 'Skip this word',
  replyNext: 'Next card',
  // Kai notices that the new words are too easy or too hard (docs/v2/round-2.md 7, src/kai/notice.ts).
  noticeEasyAsk: 'I feel these words are **easy** for you. Is that right?',
  noticeHardAsk: 'I feel these words are **hard** for you. Is that right?',
  noticeEasyYes: 'Yes, too easy',
  noticeHardYes: 'Yes, too hard',
  noticeNo: 'No, they’re fine',
  noticeEasyWatch: 'OK. I’ll watch your next **20** words. If they are still easy, I’ll change your decks to match your level.',
  noticeHardWatch: 'OK. I’ll watch your next **20** words. If they are still hard, I’ll change your decks to match your level.',
  noticeKeep: 'OK, we keep going.',
  noticeEasyChanged: 'Your new words were still **easy**, so I changed your decks to match your level ✅',
  noticeHardChanged: 'Your new words were still **hard**, so I changed your decks to match your level ✅',
  noticeChangedAdded: 'New deck: {title}',
  noticeChangedHarder: 'Decks one step harder: **{count}**',
  noticeChangedEasier: 'Decks that are easier now: **{count}**',
  noticeChangedOther: 'Decks with other words: **{count}**',
  noticeChangedRemoved: 'Removed: {title}',
  // Round 4, flow 2 (docs/v2/round-4.md B2): step 1 only tells, step 2 asks.
  noticeEasyTell: 'I see these words are **easy** for you. I’m watching your next **20** words. If they are still easy, I’ll make your decks fit your level.',
  noticeHardTell: 'I see these words are **hard** for you. I’m watching your next **20** words. If they are still hard, I’ll make your decks fit your level.',
  noticeOk: 'OK 👍',
  noticeEasyAskChange: 'Your words are still **easy** for you. I want to make your decks **harder** to fit your level. Shall I?',
  noticeHardAskChange: 'Your words are still **hard** for you. I want to make your decks **easier** to fit your level. Shall I?',
  noticeChangeYes: 'Yes, change them',
  noticeChangeNo: 'No, keep them',
  noticeChanging: 'OK! I’m changing your decks now. It takes about half a minute.',
  noticeNoChange: 'There are no decks I can change right now. We keep going.',
  noticeChangeFailed: 'I could not change your decks this time 😔 Your plan is as it was.',
  // V3 batch 0 (2026-12-08): after round 1, Kai speaks about the next 10 cards; the plan never changes (src/kai/notice.ts).
  noticeEasyNext: 'These words look **easy** for you 😄 I’m watching, and I’ll make your next **10 cards** a bit harder.',
  noticeCool: 'Cool, I’ll keep swiping 👍',
  noticeHardNextAsk: 'These words look **hard** right now 😅 Shall I make your next **10 cards** a bit easier?',
  noticeHardNextYes: 'Yes, easier please',
  noticeHardNextNo: 'No, I like a challenge',
  noticeHardNextDone: 'Done! Your next **10 cards** will be easier 🌱 Keep swiping.',
  noticeHardNextKeep: 'Love it! 💪 We keep going as we are.',
  // b20-level-fit (Hamid, 2026-12-12; src/kai/notice.ts): after the first round Kai always says how the words felt, and
  // the notice checks the next decks one by one. New keys (not new text for the old ones), so every kept language
  // gets them translated.
  firstEasy: 'These first words looked **easy** for you 😄 I’m checking your next decks. I’ll only change the ones that don’t fit.',
  firstHard: 'Some of these first words were **hard** 💪 That’s normal at the start. I’m checking your next decks, and I’ll only make the ones that are too hard easier.',
  firstFit: 'Congrats on your first practice! 🎉 The level of your cards looks right. If you have a question or want to change anything, I can help you change your plan.',
  noticePlanChange: 'Change my plan',
  noticeEasyCheck: 'These words look **easy** for you 😄 I’m checking your next decks, and I’ll only change the ones that don’t fit.',
  noticeHardCheckAsk: 'Some of your words are **hard** right now. Shall I check your next decks and make the ones that are too hard easier?',
  noticeHardCheckYes: 'Yes, please',
  noticeHardCheckDone: 'OK! I’m checking your next decks now.',
  fitChanged: 'I checked your next decks and changed only the ones that didn’t fit ✅',
  fitKept: 'Your other next decks already fit you.',
  fitNone: 'I checked your next decks. They already fit you.',
  // Round 5, the Kai tab (docs/v2/round-5.md A, src/kai/tab.ts): the add row's questions, the fixed replies that keep the
  // talk going, and the openers made without the model.
  tabAskWord: 'Which word do you want to add? ✏️',
  tabAskDeck: 'What should your deck be about? 📚',
  tabMore: 'Tell me more',
  tabQuiz: 'Quiz me',
  tabUseIt: 'Use it in a sentence', // after a word card
  tabQuizAsk: 'Do you know **{word}**? Tap its meaning 🤔', // "Quiz me" in the Kai tab: a quiz the server makes
  tabQuizRight: 'Right! ✅ **{word}** = {meaning}',
  tabQuizWrong: 'Not quite 🙂 **{word}** = {meaning}',
  tabQuizAgain: 'Another quiz',
  tabPracticeNow: 'Practice now', // b20: the tab is called Practice (was tabPractice, "Practice in Review")
  tabGoPractice: 'Let’s practice! 🚀',
  openerNewWordJob: 'A word for my job',
  tabAddWord: 'Want to add **{word}** to your words?', // the line with a word card on a word the learner does not have yet
  openerNewWord: 'Did you hear a new word today? Tell me and I’ll **add** it ✏️',
  openerNewWordYes: 'Yes, one word',
  openerNewWordNo: 'Not today',
  openerPraise: 'You learned **{count}** words so far, like **{first}** and **{second}** 🎉',
  openerPraiseTry: 'Try a sentence',
  // Build 12 (93): the line over a table of several words. (94): the teaching moments, said by the day's opener with
  // their suggestion chips (src/kai/teach.ts). (95): Kai's line when it is opened from a card.
  tabAddWords: 'Here are your **{count}** words. Shall I add them all?',
  teachWord: 'Did you know you can **add your own words**? Tell me one you’d like to learn ✏️',
  teachWordSurprise: 'Surprise me',
  teachLater: 'Maybe later',
  teachDeck: 'You can make a **deck** on any topic 📚 Which topic?',
  teachDeckTravel: 'Travel',
  teachDeckFood: 'Food',
  teachDeckWork: 'My work',
  tabAboutWord: 'Let’s look at **{word}**. What do you want to do with it?',
  // 2026-12-14: the three things the app offers under that line. They were app texts, so they showed in the app's
  // language whatever the translation switch said. As script keys the app has them in both languages.
  tabWordSentence: 'Make a sentence with “{word}”',
  tabWordExamples: 'More examples of “{word}”',
  tabWordQuestion: 'I have a question about “{word}”',
  // Kai chat step 1 (the daily note, src/kai/note.ts). noteExample and noteGap are options under a note; noteFallback
  // is the line of the safe note, which the server makes with no model, before the card's own example sentence.
  noteExample: 'Show me an example',
  noteGap: 'Fill the gap',
  noteFallback: 'You know **{word}**. Here it is in a sentence:',
  // Kai chat step 1, part B (the talk after the note; src/kai/options.ts, src/kai/stop.ts). Options: tabTryAgain,
  // tabBetterWay, tabAnotherWord (after a sentence), tabGoOn (the one option of a closing), noteAdd, noteQuiz (under a
  // note). Kai's own lines: tabClose1 to 3 (the closing, picked by the day), tabSentenceAsk, tabGapAsk.
  tabTryAgain: 'Try again',
  tabBetterWay: 'Show me a better way to say it',
  tabAnotherWord: 'Another word',
  tabGoOn: 'Keep going',
  tabClose1: 'Nice work today 🌱 See you tomorrow!',
  tabClose2: 'That’s enough for today. Well done! 👏',
  tabClose3: 'Good talk today 😊 Come back tomorrow for a new note.',
  tabSentenceAsk: 'Your turn ✍️ Write one sentence with **{word}**.',
  tabGapAsk: 'Which word fits in the gap? 🤔',
  // 2026-12-15: two options Kai's model writes itself; here so they always have their line in the learner's language.
  tabAnotherExample: 'Another example',
  tabAnotherWay: 'Another way to say it',
  noteAdd: '+ Add “{word}”',
  noteQuiz: 'Quiz me on “{word}”',
} as const;

export const ENGLISH_SCRIPT: Record<string, string> = { ...LINES };
export const SCRIPT_KEYS = Object.keys(ENGLISH_SCRIPT);

export const marks = (text: string) => [(text.match(/\{[a-z]+\}/g) ?? []).sort().join(), (text.match(/\*\*/g) ?? []).length].join('|');

// One translated line is good when it is short and not empty, and it kept its place holders and bold marks.
export const goodLine = (key: string, text: unknown): text is string => typeof text === 'string' && text.trim().length > 0 && text.length <= 200 && marks(text) === marks(ENGLISH_SCRIPT[key] ?? '');

// The good lines of a translated script: our keys only, trimmed.
export function goodLines(lines: unknown): Record<string, string> {
  if (!lines || typeof lines !== 'object') return {};
  const got = lines as Record<string, unknown>;
  return Object.fromEntries(SCRIPT_KEYS.flatMap((key) => (goodLine(key, got[key]) ? [[key, (got[key] as string).trim()]] : [])));
}

// A translated script is good when every key has a good line.
export function goodScript(lines: unknown): lines is Record<string, string> {
  if (!lines || typeof lines !== 'object') return false;
  return SCRIPT_KEYS.every((key) => goodLine(key, (lines as Record<string, unknown>)[key]));
}

// "en", "English", "english " → English needs no translation.
export const isEnglish = (language: string) => ['en', 'english'].includes(language.trim().toLowerCase()) || language.trim().toLowerCase().startsWith('en-');

// b20-language-guess (Hamid, 2026-12-12): Kai's fixed lines are made ahead of time for each approved language, one
// file per language in src/kai/script-texts/<code>.json (en.json is the English source, `npm run kai:script:en`).
// A language with a file is answered from it: no model call and no database read. Persian (fa) is the first one.
// test/unit/kai-script-files.test.ts checks every file: every key, the same place holders and **bold** count.
const OWN_NAMES: Record<string, string> = { فارسی: 'fa', farsi: 'fa' };
export const scriptLanguageCode = (language: string): string | null => {
  const name = language.trim().toLowerCase();
  return OWN_NAMES[name] ?? listedLanguage(name)?.code ?? null;
};
const files = new Map<string, Record<string, string> | null>();
function scriptFile(language: string): Record<string, string> | null {
  const code = scriptLanguageCode(language);
  if (!code || code === 'en') return null;
  if (!files.has(code)) {
    const url = new URL(`./script-texts/${code}.json`, import.meta.url);
    let lines: Record<string, string> | null;
    try {
      lines = existsSync(url) ? goodLines(JSON.parse(readFileSync(url, 'utf8'))) : null;
    } catch {
      lines = null;
    }
    files.set(code, lines && Object.keys(lines).length > 0 ? lines : null);
  }
  return files.get(code) ?? null;
}

// The script in one language, for GET /v1/kai/script (src/routes/kai.ts) and for server code that says Kai's fixed
// lines itself (src/kai/notice.ts). English is built in. Another language is read from the kept copy.
//
// The script grows: a new key has no kept line yet. The rules (2026-12-03, after Persian learners got English):
// - A kept line that is good is always used. A missing or bad line is English until it is translated.
// - Only the missing lines are translated. Every line that comes back good is kept, also when others came back bad.
// - With kept lines to show, a request waits `waitMs` at most for the new lines; then it answers with the kept lines
//   and English for the rest, and the translation goes on and is kept for the next request.
// - With nothing kept (a new language) the request waits for the translation, as before.
// - A language with a file (above) skips all of this: the file, with English for a key it does not have yet.
// Nothing here throws: the worst answer is the English script.
export type ScriptReader = (language: string) => Promise<Record<string, string>>;
type ScriptDeps = { kaiScripts?: { get(language: string): Promise<Record<string, string> | null>; save(language: string, lines: Record<string, string>): Promise<void> }; scriptTranslator?: { translate(language: string, english: Record<string, string>): Promise<Record<string, string>> } };
const WAIT_MS = 12_000; // a first translation of the whole script takes about 10 seconds, and the app waits for that
const inOrder = (lines: Record<string, string>) => Object.fromEntries(SCRIPT_KEYS.flatMap((key) => (key in lines ? [[key, lines[key]!]] : [])));
const withEnglish = (lines: Record<string, string>) => ({ ...ENGLISH_SCRIPT, ...lines });

export function scriptReader(deps: ScriptDeps, opts: { waitMs?: number } = {}): ScriptReader {
  const waitMs = opts.waitMs ?? WAIT_MS;
  // One run per language at a time: the app asks early, then the chat asks, and both share one translation.
  const running = new Map<string, { kept: Promise<Record<string, string>>; full: Promise<Record<string, string>> }>();

  // Translate the missing lines and keep what is good. Gives the lines we have after it.
  async function fill(name: string, key: string, have: Record<string, string>): Promise<Record<string, string>> {
    const missing = SCRIPT_KEYS.filter((k) => !(k in have));
    if (missing.length === 0) return have;
    try {
      const answer = await deps.scriptTranslator!.translate(name.trim(), Object.fromEntries(missing.map((k) => [k, ENGLISH_SCRIPT[k]!])));
      const fresh = Object.fromEntries(Object.entries(goodLines(answer)).filter(([k]) => !(k in have)));
      if (Object.keys(fresh).length === 0) return have;
      const lines = { ...have, ...fresh };
      // Another server may have kept lines meanwhile: its lines stay, ours are added.
      await deps.kaiScripts!.get(key).then((now) => deps.kaiScripts!.save(key, inOrder({ ...lines, ...goodLines(now) }))).catch(() => undefined);
      return lines;
    } catch {
      return have;
    }
  }

  return async (name) => {
    const file = scriptFile(name);
    if (file) return withEnglish(file);
    if (!name.trim() || isEnglish(name) || !deps.kaiScripts || !deps.scriptTranslator) return ENGLISH_SCRIPT;
    const key = name.trim().toLowerCase();
    let run = running.get(key);
    if (!run) {
      const kept = deps.kaiScripts.get(key).then(goodLines, () => ({}));
      const full = kept.then((have) => fill(name, key, have)).then(withEnglish, () => ENGLISH_SCRIPT);
      run = { kept, full };
      running.set(key, run);
      void full.finally(() => running.delete(key));
    }
    const have = await run.kept;
    if (Object.keys(have).length === 0) return run.full;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<Record<string, string>>((resolve) => (timer = setTimeout(() => resolve(withEnglish(have)), waitMs)));
    return Promise.race([run.full, late]).finally(() => clearTimeout(timer));
  };
}
