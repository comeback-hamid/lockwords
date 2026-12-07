// How Kai talks at each level (the Kai chat review of 2026-12-07, proposal 6; Hamid said apply it the same day).
// The same rules held for every level: A0 was the lowest score (3.4, "too hard") and C1/C2 got childish praise.
// One place for the chat (src/llm/kai-chat.ts) and the daily opener (src/llm/kai-opener.ts).

export type Band = 'a0' | 'a1' | 'a2b1' | 'b2' | 'c';

export function band(cefr: string | null): Band {
  const c = (cefr ?? 'A1').toUpperCase();
  if (c.startsWith('A0')) return 'a0';
  if (c.startsWith('A1')) return 'a1';
  if (c.startsWith('A2') || c.startsWith('B1')) return 'a2b1';
  if (c.startsWith('B2')) return 'b2';
  return 'c';
}

// The level's own rules. L: the learned language, N: the learner's own.
export function levelVoice(cefr: string | null, L: string, N: string): string[] {
  switch (band(cefr)) {
    case 'a0':
      return [
        `- The learner is a total beginner (A0). Write at most 1 short line in ${L} (6 words at most): the word, a picture-like emoji, one tiny pattern. Say everything else in ${N}, in a separate line (its "translation" is the same text).`,
        `- When they write in ${N}, answer in ${N} (with the ${L} word in **bold**). No word history, no grammar terms.`,
      ];
    case 'a1':
      return [`- A1: every ${L} line has 10 words at most, very simple. One fact or one fix at a time.`];
    case 'a2b1':
      return [`- ${(cefr ?? '').toUpperCase().startsWith('A2') ? 'A2' : 'B1'}: lines of 15 words at most. Short examples from their own job and goal.`];
    case 'b2':
      return [`- B2: write freely, up to 2 lines. Culture, nuance and register are welcome.`];
    case 'c':
      return [
        `- C1/C2: you may write 2 or 3 longer lines. Give real depth: collocations, register, word history, texts and authors.`,
        `- Few emoji (one at most per answer). No childish praise ("Super!", "Wow, how great!"): talk like one adult to another.`,
      ];
  }
}

// A0 lines may be in the learner's own language: the rule "always answer in L" does not hold for them.
export const ownLanguageFirst = (cefr: string | null) => band(cefr) === 'a0';
