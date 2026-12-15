import { z } from 'zod';

import { plainText } from '../kai/plain-text.js';

// AI task: judge one sentence the learner wrote with a word, and answer as Kai in short lines (**bold** allowed).
// chat: the language Kai speaks in the learner's chats. 'target' = the language they learn, with each line also in
// their own language (`translations`, one per line) for the translation switch. 'native' = their own language only.
// avoid: example sentences Kai must not give again: the card's own example and every one given before (src/llm/examples.ts).
export type UseItInput = { word: string; translation: string; sentence: string; learningLanguage: string; nativeLanguage: string; chat?: 'native' | 'target'; avoid?: string[] };
// followUp: one short question the learner might ask next about the word (for example "Why “le”?"), or nothing.
// The follow-up question is a button: it shows its text as it is, so no ** marks.
const button = (max: number) => z.string().transform((t) => plainText(t).trim()).pipe(z.string().min(1).max(max));
export const UseItSchema = z.object({ good: z.boolean(), lines: z.array(z.string().min(1).max(200)).min(1).max(4), followUp: button(60).nullish(), followUpTranslation: button(120).nullish().catch(null), translations: z.array(z.string()).nullish(), examples: z.array(z.string()).nullish().catch(null) }); // examples: every full example sentence in `lines`, as plain text (never sent to the app)
export type UseItResult = z.infer<typeof UseItSchema>;
// V3 batch 3 (Hamid, 2026-12-08): Make a sentence as a practice card gets a short answer: one verdict and, only when
// needed, one fixed sentence. Kai encourages: `good` is false only when the sentence is empty, does not use the word
// (or a form of it), or cannot be understood.
// Build 12 (Hamid, 2026-12-09, item 99): not strict. A fine sentence, or one with only a tiny slip, is "Great!" with no
// `fix` and no `tip`. A real grammar problem gets `tip`: one short line that names the fix, the right and the wrong
// words in **bold** ("Use **were**, not **was**."), and `fix`: the whole sentence said right (an older app shows it).
// Build 18 (Hamid, 2026-12-09, item 111): the two are shown apart. `verdict` is the feedback line: short praise
// ("Great!", "Amazing!", "Well done!"), or a kind "Next time, …" line when the sentence was poor. It reads well alone
// (builds 16 and 17 show it with the tip in one box). `tip` is its own small box, only when really needed.
// Item 110: from B1 all of it is in the learned language (`practiceIn`, src/plan/learner.ts).
export const ShortVerdictSchema = z.object({ good: z.boolean(), verdict: z.string().min(1).max(60), fix: z.string().min(1).max(200).nullish(), tip: z.string().min(1).max(120).nullish().catch(null) });
export type ShortVerdict = z.infer<typeof ShortVerdictSchema>;
export type UseItJudge = { check(input: UseItInput): Promise<UseItResult>; short?(input: UseItInput): Promise<ShortVerdict> };
