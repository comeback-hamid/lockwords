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
} as const;

export const ENGLISH_SCRIPT: Record<string, string> = { ...LINES };
export const SCRIPT_KEYS = Object.keys(ENGLISH_SCRIPT);

export const marks = (text: string) => [(text.match(/\{[a-z]+\}/g) ?? []).sort().join(), (text.match(/\*\*/g) ?? []).length].join('|');

// A translated script is good when it has every key, every text is short and not empty, and each line kept its
// place holders and bold marks.
export function goodScript(lines: unknown): lines is Record<string, string> {
  if (!lines || typeof lines !== 'object') return false;
  const got = lines as Record<string, unknown>;
  return SCRIPT_KEYS.every((key) => {
    const text = got[key];
    return typeof text === 'string' && text.trim().length > 0 && text.length <= 200 && marks(text) === marks(ENGLISH_SCRIPT[key]!);
  });
}

// "en", "English", "english " → English needs no translation.
export const isEnglish = (language: string) => ['en', 'english'].includes(language.trim().toLowerCase()) || language.trim().toLowerCase().startsWith('en-');
