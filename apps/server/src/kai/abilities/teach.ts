import { z } from 'zod';

import type { KaiContext } from '../../llm/kai-chat.js';
import { mayTeach, type TeachWhat } from '../teach.js';
import type { Ability } from './index.js';

// Build 12 (94): the teaching moments are part of Kai's plan. Kai is told what the learner never did and what it
// already taught, may bring one of the two up at a natural moment, and says so with `taught`, so the server knows
// (src/kai/teach.ts has the rules; the day's opener teaches by itself, src/kai/tab.ts).
const NAMES: Record<TeachWhat, string> = { add_word: 'adding their own words', make_deck: 'making a deck on any topic' };

// What Kai may teach in this answer: only in a talk (never in a hello or about an event), by the rules of teach.ts.
export function teachNow(c: KaiContext): TeachWhat[] {
  if (!c.memory || c.opening || c.event || c.userText === null) return [];
  if (c.tab?.opener && /^teach_/.test(c.tab.opener.kind)) return []; // the learner is answering a teaching moment right now
  if (c.tab?.asked) return []; // they are adding a word or making a deck right now
  return mayTeach(c.memory.teach, new Date(c.memory.now));
}

export const teachAbility = {
  answer: {
    // Extra: anything but the two names is dropped, it never fails Kai's lines.
    taught: z
      .unknown()
      .optional()
      .transform((t) => (t === 'add_word' || t === 'make_deck' ? (t as TeachWhat) : undefined)),
  },
  shape: `"taught": "add_word" | "make_deck" | null`,
  rules: (c: KaiContext) => {
    const may = teachNow(c);
    if (!may.length) return [];
    return [
      ``,
      `Teaching moments (part of your plan for this learner):`,
      ...(may.includes('add_word') ? [`- They have never added a word of their own. At a natural moment you may tell them: "Did you know you can add your own words? Tell me one you'd like to learn." (in your own words, in the chat's language). Then set "taught": "add_word".`] : []),
      ...(may.includes('make_deck') ? [`- They have never made a deck of their own. At a natural moment you may tell them: "You can make a deck on any topic. Which topic?" (in your own words), and give 2 or 3 topic ideas as "options". Then set "taught": "make_deck".`] : []),
      `- A natural moment: the talk is calm, they just finished something, or they ask what else they can do. Never in the middle of a question, a sentence try or a quiz, and never when they asked for something else.`,
      `- At most one of these in an answer, as its last line, and only if you did not already bring it up in the chat so far. In every other answer "taught" is null.`,
    ];
  },
  facts: (c: KaiContext) => {
    const t = c.memory?.teach;
    if (!t) return [];
    const lines: string[] = [];
    for (const what of ['add_word', 'make_deck'] as const) {
      const told = t.taught.filter((x) => x.what === what).sort((a, b) => a.at.getTime() - b.at.getTime());
      if (told.length) lines.push(`You already taught them about ${NAMES[what]} (${told.length} time${told.length === 1 ? '' : 's'}, last on ${told.at(-1)!.at.toISOString().slice(0, 10)}).`);
    }
    return lines;
  },
} satisfies Ability;
