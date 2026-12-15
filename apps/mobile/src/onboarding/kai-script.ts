import { languageNameIn } from '@/i18n/language-names';
import type { KaiState } from '@/kai/states';

import type { LanguageChoice } from './store';

// Kai's fixed lines for the onboarding chat (O10 to O10f). **word** = bold.
// The English lines below are the built-in copy. Other languages come from the server (`GET /v1/kai/script`,
// same keys as apps/server/src/kai/script.ts: translated once per language and kept) and are read through `makeScript`.
// Kai's questions after the name are not here: the server writes them for each learner (`api.kaiOnboarding`).
// name: Kai asks the name. questions: Kai's 2 to 4 questions. making: the plan is being made (no text box from here).
// ready: the plan box shows. failed: the plan could not be made; "Try again" shows.
export type Step = 'name' | 'questions' | 'making' | 'ready' | 'failed';
export type KaiPose = KaiState;

export const openingLines = (language: string) => ['Hi! I’m Kai 👋', `I’ll help you learn **${language}** words. What’s your name?`];
export const LINES = {
  niceToMeet: 'Nice to meet you, **{name}**! 🌱',
  askJob: 'What do you **do**? Your job, or what you study 💼',
  askGoal: 'What do you want to reach in the next **3 to 6 months**? 🎯',
  askFirst: 'What do you want to learn **first**? ✏️',
  makingPlan: 'Perfect. I’m making your **plan** now… ✨',
  planReady: 'Done, **{name}**! 🎉 I designed a plan for you.',
  planReadyNoName: 'Done! 🎉 I designed a plan for you.',
  planFailed: 'I could not make your plan this time 😔 Your answers are safe. Tap **Try again**.',
  backName: 'So, what’s your name? 😊',
  // The Use it chat (src/app/use-it/[id].tsx). {word} is filled in by the screen.
  useItIntro: 'Time to use a word! ✍️',
  useItWrite: 'Write one sentence with **{word}**. I’ll check it for you.',
  useItChecking: 'Checking… 👀',
  useItThinking: 'Thinking… 💭',
  useItCheckFailed: 'I could not check that. Try again.',
  useItAskFailed: 'I could not answer that. Try again.',
  replyExample: 'Show me an example',
  replySkip: 'Skip this word',
  replyNext: 'Next card',
  // Kai notices that the new words are too easy or too hard (GET /v1/kai/notice sends these lines ready to show; the
  // server test "the app's built-in English lines are the same as the server's" keeps this copy in step).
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
  // V3 batch 0 (2026-12-08): after round 1, Kai speaks about the next 10 cards (server: src/kai/notice.ts).
  noticeEasyNext: 'These words look **easy** for you 😄 I’m watching, and I’ll make your next **10 cards** a bit harder.',
  noticeCool: 'Cool, I’ll keep swiping 👍',
  noticeHardNextAsk: 'These words look **hard** right now 😅 Shall I make your next **10 cards** a bit easier?',
  noticeHardNextYes: 'Yes, easier please',
  noticeHardNextNo: 'No, I like a challenge',
  noticeHardNextDone: 'Done! Your next **10 cards** will be easier 🌱 Keep swiping.',
  noticeHardNextKeep: 'Love it! 💪 We keep going as we are.',
  // b20-level-fit (server: src/kai/notice.ts): Kai's first-round message and the deck-fit check.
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
  // Round 5, the Kai tab (server: src/kai/tab.ts). The app shows tabAskWord / tabAskDeck itself; the rest are written by the server.
  tabAskWord: 'Which word do you want to add? ✏️',
  tabAskDeck: 'What should your deck be about? 📚',
  tabMore: 'Tell me more',
  tabQuiz: 'Quiz me',
  tabUseIt: 'Use it in a sentence',
  tabQuizAsk: 'Do you know **{word}**? Tap its meaning 🤔',
  tabQuizRight: 'Right! ✅ **{word}** = {meaning}',
  tabQuizWrong: 'Not quite 🙂 **{word}** = {meaning}',
  tabQuizAgain: 'Another quiz',
  tabPracticeNow: 'Practice now',
  tabGoPractice: 'Let’s practice! 🚀',
  openerNewWordJob: 'A word for my job',
  tabAddWord: 'Want to add **{word}** to your words?',
  openerNewWord: 'Did you hear a new word today? Tell me and I’ll **add** it ✏️',
  openerNewWordYes: 'Yes, one word',
  openerNewWordNo: 'Not today',
  openerPraise: 'You learned **{count}** words so far, like **{first}** and **{second}** 🎉',
  openerPraiseTry: 'Try a sentence',
  // Build 12 (93, 94, 95): the line over a table of several words, the teaching moments, Kai's line about a card.
  tabAddWords: 'Here are your **{count}** words. Shall I add them all?',
  teachWord: 'Did you know you can **add your own words**? Tell me one you’d like to learn ✏️',
  teachWordSurprise: 'Surprise me',
  teachLater: 'Maybe later',
  teachDeck: 'You can make a **deck** on any topic 📚 Which topic?',
  teachDeckTravel: 'Travel',
  teachDeckFood: 'Food',
  teachDeckWork: 'My work',
  tabAboutWord: 'Let’s look at **{word}**. What do you want to do with it?',
  tabWordSentence: 'Make a sentence with “{word}”',
  tabWordExamples: 'More examples of “{word}”',
  tabWordQuestion: 'I have a question about “{word}”',
  // Kai chat step 1 (the daily note): the server writes these lines; here so every language has them.
  noteExample: 'Show me an example',
  noteGap: 'Fill the gap',
  noteFallback: 'You know **{word}**. Here it is in a sentence:',
  // Kai chat step 1, part B (the talk after the note): the server writes these too.
  tabTryAgain: 'Try again',
  tabBetterWay: 'Show me a better way to say it',
  tabAnotherWord: 'Another word',
  tabGoOn: 'Keep going',
  tabClose1: 'Nice work today 🌱 See you tomorrow!',
  tabClose2: 'That’s enough for today. Well done! 👏',
  tabClose3: 'Good talk today 😊 Come back tomorrow for a new note.',
  tabSentenceAsk: 'Your turn ✍️ Write one sentence with **{word}**.',
  tabGapAsk: 'Which word fits in the gap? 🤔',
  tabAnotherExample: 'Another example',
  tabAnotherWay: 'Another way to say it',
  noteAdd: '+ Add “{word}”',
  noteQuiz: 'Quiz me on “{word}”',
} as const;

// Kai's state follows the chat (kai-chat-live). One place decides it, in this order.
// The New words chat uses the same rules with its own moments (generating, drawing, topic).
export const QUIET_MS = 20_000;
export type ChatMoment = {
  step: Step | 'generating' | 'drawing' | 'topic';
  opened: boolean; // the chat just opened, nothing typed yet
  typing: boolean; // a dots bubble shows
  waiting: boolean; // the app waits for the server
  composerText: boolean; // the user is typing
  quiet: boolean; // the user's turn, nothing happened for QUIET_MS
  failed: boolean; // a server call just failed
};
export function kaiStateFor(m: ChatMoment): KaiState {
  if (m.failed || m.step === 'failed') return 'oops';
  if (m.step === 'generating' || m.step === 'making') return 'making';
  if (m.waiting) return 'thinking';
  if (m.typing) return 'speaking';
  if (m.composerText) return 'listening';
  if (m.step === 'drawing') return 'making'; // Kai draws, unless it is busy with the learner (the lines above)
  if (m.quiet) return 'waiting';
  if (m.step === 'ready') return 'celebrate';
  if (m.opened) return 'greeting';
  return 'idle';
}

// --- Kai's lines by key, in the learner's language ---

// How long the chat waits for the script in another language before it starts in English.
export const SCRIPT_WAIT_MS = 8000; // the first translation of a language can take this long on the server

const [hi, askName] = openingLines('{language}') as [string, string];
// The same keys as the server's script (apps/server/src/kai/script.ts). A server test keeps the two in step.
export const ENGLISH_SCRIPT: Record<string, string> = { hi, askName, ...LINES };

export type ScriptMaps = { native: Record<string, string>; learning: Record<string, string> };
export type ScriptLine = { text: string; translation?: string };
// `underVars`: other values for the translation under the line (a language name in the learner's own language).
export type Script = { line(key: string, vars?: Record<string, string>, underVars?: Record<string, string>): ScriptLine };

export const isEnglish = (l: LanguageChoice | null) => l?.code === 'en' || l?.name.trim().toLowerCase() === 'english';

// Kai's lines for this chat (V2): Kai speaks the language being learned, and each line carries the same line in the
// learner's own language for the translation switch. No loaded script = English.
export function makeScript(maps: ScriptMaps | null): Script {
  const main = maps ? maps.learning : ENGLISH_SCRIPT;
  const under = maps ? maps.native : null;
  const raw = (map: Record<string, string>, key: string) => map[key] ?? ENGLISH_SCRIPT[key] ?? key; // a key the map does not have falls back to English
  const fill = (text: string, vars?: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_all, name: string) => vars?.[name] ?? '');
  return {
    line(key, vars, underVars) {
      const text = fill(raw(main, key), vars);
      const translation = under ? fill(raw(under, key), underVars ?? vars) : undefined;
      return translation && translation !== text ? { text, translation } : { text };
    },
  };
}

// The {language} of Kai's first line, for the line and for its translation: the learned language named in the
// language of each side ("Te ayudaré … **español**" over "… **اسپانیایی** …"). With no loaded script the line is English.
export function askNameVars(learning: LanguageChoice | null, speaks: LanguageChoice | null, loaded: boolean): [Record<string, string>, Record<string, string>] {
  const value = learning ? (learning.code ?? learning.name) : '';
  const lineLanguage = loaded ? (learning?.code ?? 'en') : 'en';
  return [{ language: languageNameIn(value, lineLanguage) }, { language: languageNameIn(value, speaks?.code ?? 'en') }];
}
