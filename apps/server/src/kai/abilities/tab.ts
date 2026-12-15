import { z } from 'zod';

import type { KaiContext } from '../../llm/kai-chat.js';
import type { Ability } from './index.js';

// Round 5 (docs/v2/round-5.md A, docs/v2/contract.md 13b): Kai in the Kai tab. Every answer ends with something to
// answer; Kai may ask for a sentence with one of the learner's words (`sentence`), and the learner's next typed text is
// then judged by the server (src/kai/tab.ts), not by Kai.

export const MAX_SENTENCE_WORD_CHARS = 60;

export const tabAbility = {
  answer: {
    // Extra: anything that is not a short text is dropped, it never fails Kai's lines.
    sentence: z
      .unknown()
      .optional()
      .transform((s) => (typeof s === 'string' && s.trim() && s.trim().length <= MAX_SENTENCE_WORD_CHARS ? s.replaceAll('**', '').trim() : undefined)),
  },
  shape: `"sentence": string | null`,
  rules: (c: KaiContext) =>
    c.tab
      ? [
          ``,
          `The Kai tab:`,
          ...(c.tab.talk
            ? [
                `- Give 2 or 3 "options" with every answer, made for what was just said: each is a next step the learner can tap (see an example, try the word, something about their own life, one more thing about the word). Never an option that only says thanks, OK, yes, no or goodbye: it would end the talk.`,
                `- Your last line need not be a question. Ask one only when it is natural; most answers end with a statement.`,
                `- Never start a quiz or a test yourself. The learner asks for one with "Quiz me".`,
              ]
            : [`- End every answer with a question, or give 2 or 3 "options". The learner must always have something to answer.`]),
          `- When the learner wants to use a word in a sentence ("Use it in a sentence"), ask them for one sentence with it and set "sentence" to that word. Do not make the sentence for them.`,
          `- You may ask the learner to write one sentence with one of their words, to practice it. Then set "sentence" to that word exactly as in their word list. The app judges their next sentence; you do not. In every other answer "sentence" is null.`,
          `- A sentence the learner makes must be in ${c.learningLanguage}. Never praise or accept a sentence written in ${c.nativeLanguage} as a made sentence, also when it is right: say kindly that it is right in ${c.nativeLanguage}, and ask for it in ${c.learningLanguage}. Never offer the sentence in ${c.nativeLanguage} as an option.`,
        ]
      : [],
  facts: (c: KaiContext) => {
    const o = c.tab?.opener;
    const lines: string[] = [];
    if (o) {
      lines.push(`Your newest line was today's opener (${o.kind.replace('_', ' ')}${o.word ? `, about "${o.word}"` : ''}). The learner now answers it.`);
      if (o.kind === 'quiz' && o.answer && o.tapped === false) lines.push(`It was a quiz: the right meaning is "${o.answer}". The learner did not tap a meaning, they wrote something else: never say they were right. Answer what they wrote, then give the right meaning kindly.`);
      else if (o.kind === 'quiz' && o.answer) lines.push(`It was a quiz: the right meaning is "${o.answer}". Say kindly if they were right; if not, give the right meaning.`);
      if (o.kind === 'new_word') lines.push(`You asked if they heard a new word today. If they name one, give a word card for it. If they ask for a word for their job, give a word card with a useful word for their job.`);
      const games: Record<string, string> = { which_right: 'a "Which is right?" game: the right sentence is', fill_gap: 'a gap to fill: the right word is' };
      if (games[o.kind] && o.answer) {
        if (o.tapped === false) lines.push(`It was ${games[o.kind]} "${o.answer}". The learner did not tap an answer, they wrote something else: never say they were right. Answer what they wrote, then give the right answer kindly.`);
        else lines.push(`It was ${games[o.kind]} "${o.answer}". Say kindly if they were right; if not, give the right one and say why in a few words.`);
      }
      // Kai chat step 1: the daily note. Its example sentence and its quiz are answered by the server; the rest is Kai's.
      if (o.kind === 'note') lines.push(`It was your daily note: one small new thing about their word${o.word ? ` "${o.word}"` : ''}${o.note ? ` (the kind of note: ${o.note.replace('_', ' ')})` : ''}. Stay with that word. Answer in 1 or 2 short lines; say nothing about the word you are not sure of.`);
      if (o.kind === 'yesterday') lines.push(`It picked up your last talk. Go on with it naturally.`);
      if (o.kind === 'streak') lines.push(`It celebrated their streak. If they want to keep going, offer to practice.`);
      // Build 12 (94): the teaching moments.
      if (o.kind === 'teach_word') lines.push(`You told them they can add their own words, and asked for one they would like to learn. If they name a word${c.tab?.manyWords ? ' (or several)' : ''}, give the word card for it. If they ask for a word for their job, or to be surprised, give a word card with a useful word for them that is not in their words. If they say no or later, say OK kindly in one line.`);
      if (o.kind === 'teach_deck') lines.push(`You told them you can make a deck on any topic, and asked which topic. Offer 1 deck idea about the topic they say. If they say no or later, say OK kindly in one line.`);
    }
    // Build 12 (95): the Kai button on a card's back.
    if (c.tab?.card) lines.push(`The learner opened you from their card of "${c.tab.card.word}" (${c.tab.card.translation}), and you asked what they want to do with it. Their message is about this word: help with it (a sentence to try, more examples, or their question).`);
    // 2026-12-14: Kai asked for a sentence and the learner's text is not it (written in their own language, or a tap).
    if (c.tab?.sentenceAsk) lines.push(`You asked the learner to write one sentence with "${c.tab.sentenceAsk.word}". Their message now is not that sentence yet. If it is a sentence in ${c.nativeLanguage}, do not praise it as the sentence: ask kindly for it in ${c.learningLanguage}. While you still wait for their sentence, set "sentence" to "${c.tab.sentenceAsk.word}" again; when they skip the word or want something else, leave it null.`);
    // 2026-12-15: «با آن یک جمله بساز» can be read as "you make a sentence"; the option was "Use it in a sentence".
    if (c.tab?.option) lines.push(`Their message is a tap on your option "${c.tab.option}", in ${c.nativeLanguage}. Answer that option.`);
    // Kai chat step 1, part B: the good stop (src/kai/stop.ts).
    if (c.tab?.close) lines.push(`This answer ends today's short talk. First answer their message in full, as always. Then end with one short, warm closing line (well done, see you tomorrow). That last line must not be a question. Do not ask for a sentence, set "sentence" to null, and give no "options".`);
    if (c.tab?.goOn) lines.push(`You had closed today's talk and the learner tapped "Keep going": they want more. Go on about today's word with one new small thing, or ask them one question about their own life with it.`);
    if (c.tab?.asked === 'add_word') lines.push(`The learner tapped "Add a word" and you asked which word. Give a word card for the word they name.`);
    if (c.tab?.asked === 'make_deck') lines.push(`The learner tapped "Make your own deck" and you asked what it should be about. Offer 1 deck idea about what they say.`);
    return lines;
  },
} satisfies Ability;
