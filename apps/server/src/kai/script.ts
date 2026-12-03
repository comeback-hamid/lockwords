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

// The script in one language, for server code that says Kai's fixed lines itself (src/kai/notice.ts). The same rule
// as GET /v1/kai/script (src/routes/kai.ts): English is built in; another language is read from the kept copy, or
// translated once and kept. Anything that goes wrong gives the English script and keeps nothing.
export type ScriptReader = (language: string) => Promise<Record<string, string>>;
type ScriptDeps = { kaiScripts?: { get(language: string): Promise<Record<string, string> | null>; save(language: string, lines: Record<string, string>): Promise<void> }; scriptTranslator?: { translate(language: string, english: Record<string, string>): Promise<Record<string, string>> } };
export function scriptReader(deps: ScriptDeps): ScriptReader {
  const making = new Map<string, Promise<Record<string, string>>>();
  const make = async (name: string, key: string) => {
    try {
      const kept = await deps.kaiScripts!.get(key);
      if (kept && goodScript(kept)) return kept;
      const lines = await deps.scriptTranslator!.translate(name.trim(), ENGLISH_SCRIPT);
      if (!goodScript(lines)) return ENGLISH_SCRIPT;
      const clean = Object.fromEntries(SCRIPT_KEYS.map((k) => [k, lines[k]!.trim()]));
      await deps.kaiScripts!.save(key, clean);
      return clean;
    } catch {
      return ENGLISH_SCRIPT;
    }
  };
  return (name) => {
    if (!name.trim() || isEnglish(name) || !deps.kaiScripts || !deps.scriptTranslator) return Promise.resolve(ENGLISH_SCRIPT);
    const key = name.trim().toLowerCase();
    const made = making.get(key) ?? make(name, key).finally(() => making.delete(key));
    making.set(key, made);
    return made;
  };
}
