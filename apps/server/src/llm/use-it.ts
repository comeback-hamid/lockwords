import { z } from 'zod';

// AI task: judge one sentence the learner wrote with a word, and answer as Kai in short lines (**bold** allowed).
// chat: the language Kai speaks in the learner's chats. 'target' = the language they learn, with each line also in
// their own language (`translations`, one per line) for the translation switch. 'native' = their own language only.
// avoid: example sentences Kai must not give again: the card's own example and every one given before (src/llm/examples.ts).
export type UseItInput = { word: string; translation: string; sentence: string; learningLanguage: string; nativeLanguage: string; chat?: 'native' | 'target'; avoid?: string[] };
// followUp: one short question the learner might ask next about the word (for example "Why “le”?"), or nothing.
export const UseItSchema = z.object({ good: z.boolean(), lines: z.array(z.string().min(1).max(200)).min(1).max(4), followUp: z.string().min(1).max(60).nullish(), translations: z.array(z.string()).nullish(), examples: z.array(z.string()).nullish().catch(null) }); // examples: every full example sentence in `lines`, as plain text (never sent to the app)
export type UseItResult = z.infer<typeof UseItSchema>;
// V3 batch 3 (Hamid, 2026-12-08): Make a sentence as a practice card gets a short answer: one verdict and, only when
// needed, one fixed sentence. Kai encourages: `good` is false only when the sentence is empty, does not use the word
// (or a form of it), or cannot be understood.
export const ShortVerdictSchema = z.object({ good: z.boolean(), verdict: z.string().min(1).max(60), fix: z.string().min(1).max(200).nullish() });
export type ShortVerdict = z.infer<typeof ShortVerdictSchema>;
export type UseItJudge = { check(input: UseItInput): Promise<UseItResult>; short?(input: UseItInput): Promise<ShortVerdict> };
