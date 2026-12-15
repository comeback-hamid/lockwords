import type { z } from 'zod';

import { z as zod } from 'zod';

import { checkLanguagePrompt, LanguageCheckSchema, type LanguageChecker } from './check-language.js';
import { buildKaiPrompt, type KaiChat } from './kai-chat.js';
import { checkCards, DECK_SIZE, DECK_SYSTEM, deckPrompt, ProposalSchema, type DeckInput, type DeckMaker, wantsMeaning, promptLanguage, inFull } from './make-deck.js';
import { checkReply, type KaiReplier } from './kai-reply.js';
import { AskSchema, type WordAsker } from './ask-word.js';
import { planPrompt, PlanSchema, type DeckPlanner } from './plan-decks.js';
import type { ScriptTranslator } from './translate-script.js';
import { ShortVerdictSchema, UseItSchema, type UseItJudge } from './use-it.js';
import { listedLanguage } from '../onboarding/languages.js';
import { marks } from '../kai/script.js';
import { nameRule } from './name.js';
import { INFORMAL_YOU, SAFE_KAI } from './kai-voice.js';
import { taughtWordRule } from '../kai/taught-word.js';
import { askJson, STRONG_MODEL } from '../plan/model.js';

const MODEL = 'claude-sonnet-5-5'; // Kai's live chat turns and quick judgements: the learner waits for each answer
// Word content (deck cards, deck titles, the deck plan, Kai's script in another language): the strongest Claude model
// (Hamid, 2026-12-08). It is the backup of gpt-6.2-astra when the server has an OpenAI key.
const CONTENT_MODEL = STRONG_MODEL;
const TIMEOUT_MS = 30_000;
const CONTENT_TIMEOUT_MS = 90_000;
const DECK_TIMEOUT_MS = 180_000; // Fable takes about 50 s for 10 cards (docs/content-recipe.md); a deck of 30 takes longer

// The real model. Used only when ANTHROPIC_API_KEY is set; tests pass a fake fetch.
// shortcut: plain fetch + one try; Langfuse prompts, tracing and "retry once" come with the llm client (see README.md).
type Fetch = typeof fetch;

// One model call that must answer with JSON matching `schema`.
// `long`: for an answer that grows with our own text (Kai's script). No thinking and a large limit, so the answer is
// never cut in the middle; a cut answer is an error and not half a JSON.
// `model`: Sonnet by default; CONTENT_MODEL for word content. Fable thinks by itself at effort low, so its limit is larger.
function asker(apiKey: string, fetchFn: Fetch, long = false, model = MODEL) {
  const strong = model === CONTENT_MODEL;
  return async function ask<T extends z.ZodType>(prompt: string, schema: T): Promise<z.infer<T>> {
    const res = await fetchFn('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify(
        strong
          ? { model, max_tokens: 16000, output_config: { effort: 'low' }, messages: [{ role: 'user', content: prompt }] }
          : { model, max_tokens: long ? 16000 : 2000, ...(long ? { thinking: { type: 'between_tools' }, output_config: { effort: 'low' } } : {}), messages: [{ role: 'user', content: prompt }] },
      ),
      signal: AbortSignal.timeout(strong ? CONTENT_TIMEOUT_MS : TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`model answered ${res.status}`);
    const body = (await res.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] };
    if (body.stop_reason === 'max_tokens') throw new Error('model answer was cut off');
    const text = body.content?.find((c) => c.type === 'text')?.text ?? '';
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1); // the model may wrap the JSON in words or a code block
    return schema.parse(JSON.parse(json));
  };
}

// The deck words: vocab-engine 2.3 prompt, effort low, JSON schema output.
const deckSchema = (withMeaning: boolean) => ({
  type: 'object',
  additionalProperties: false,
  required: ['cards'],
  properties: {
    cards: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['word', 'translation', 'example', 'example_translation', 'picture', ...(withMeaning ? ['meaning'] : [])],
        properties: { word: { type: 'string' }, translation: { type: 'string' }, example: { type: 'string' }, example_translation: { type: 'string' }, picture: { type: 'string' }, ...(withMeaning ? { meaning: { type: 'string' } } : {}) },
      },
    },
  },
});
const PROPOSAL_JSON = { type: 'object', additionalProperties: false, required: ['title', 'titleTranslation', 'reason'], properties: { title: { type: 'string' }, titleTranslation: { type: 'string' }, reason: { type: 'string' } } };
const DeckAnswer = zod.object({
  cards: zod.array(zod.object({ word: zod.string().nullish(), translation: zod.string().nullish(), example: zod.string().nullish(), example_translation: zod.string().nullish(), exampleTranslation: zod.string().nullish(), meaning: zod.string().nullish(), picture: zod.string().nullish() })),
});

// gpt-6.2-astra writes when the server has an OpenAI key (docs/content-recipe.md); the Claude call below is the backup.
async function askDeck(apiKey: string, fetchFn: Fetch, i: DeckInput, openaiKey?: string) {
  if (openaiKey) {
    const raw = await askJson({ apiKey, openaiKey, fetchFn, model: CONTENT_MODEL, system: DECK_SYSTEM, prompt: deckPrompt(i), schema: deckSchema(wantsMeaning(i)), maxTokens: 16000, timeoutMs: DECK_TIMEOUT_MS, effort: 'low' });
    return deckCards(raw, i);
  }
  const res = await fetchFn('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: CONTENT_MODEL,
      max_tokens: 32000,
      system: DECK_SYSTEM,
      messages: [{ role: 'user', content: deckPrompt(i) }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: deckSchema(wantsMeaning(i)) } },
    }),
    signal: AbortSignal.timeout(DECK_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`model answered ${res.status}`);
  const body = (await res.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] };
  if (body.stop_reason === 'refusal') throw new Error('model refused');
  const text = body.content?.find((c) => c.type === 'text')?.text ?? '';
  return deckCards(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)), i);
}

function deckCards(raw: unknown, i: DeckInput) {
  const { cards } = DeckAnswer.parse(raw);
  return checkCards(cards.map((c) => ({ word: c.word, translation: c.translation, example: c.example, exampleTranslation: c.example_translation ?? c.exampleTranslation, meaning: c.meaning, pictureHint: c.picture })), i.wordCount);
}

export function claudeDeckMaker(apiKey: string, fetchFn: Fetch = fetch, openaiKey?: string): DeckMaker {
  const ask = asker(apiKey, fetchFn, false, CONTENT_MODEL);

  // A deck is always in the language being learned: title and reason too. The learner's own language is only the translation under it.
  const propose = (i: DeckInput) => {
    const language = promptLanguage(i.learningLanguage), native = promptLanguage(i.nativeLanguage);
    return `The learner speaks ${native} and is learning ${language} at CEFR level ${i.cefr}. Their topic (it may be written in any language): "${i.topic}".
Write the title of a ${DECK_SIZE}-word flashcard deck for this topic.
- "title": one short sentence in ${language} saying what they will be able to do, in simple words for their level. Never in ${native}.
- "titleTranslation": the same sentence in ${native}.
- "reason": in ${language}, at most 4 words, why it fits them, like "For your trip".
Answer with JSON only: {"title": string, "titleTranslation": string, "reason": string}`;
  };

  return {
    propose: async (i) => {
      const { title, titleTranslation, reason } = openaiKey
        ? ProposalSchema.parse(await askJson({ apiKey, openaiKey, fetchFn, model: CONTENT_MODEL, system: DECK_SYSTEM, prompt: propose(i), schema: PROPOSAL_JSON, maxTokens: 2000, timeoutMs: TIMEOUT_MS, effort: 'low' }))
        : await ask(propose(i), ProposalSchema);
      return { title, reason, ...(titleTranslation ? { titleTranslation } : {}) };
    },
    cards: (i) => askDeck(apiKey, fetchFn, i, openaiKey),
  };
}

// The language Kai speaks in a learner's chat, and the extra ask for the translation switch (chat in the learned language).
type Spoken = { learningLanguage: string; nativeLanguage: string; chat?: 'native' | 'target' };
const spoken = (i: Spoken) => inFull(i.chat === 'target' ? i.learningLanguage : i.nativeLanguage);
// Build 23 (Hamid, 2026-12-13): the word practiced stays in the learned language inside each translation.
const alsoTranslated = (i: Spoken & { word?: string }) =>
  i.chat === 'target'
    ? `\nAlso give "translations": the same lines in ${inFull(i.nativeLanguage)}, one per line, in the same order (same emoji, same **bold** words). ${taughtWordRule(inFull(i.learningLanguage))}${i.word ? ` Here every translation keeps "${i.word}" (and any form of it you used) in ${inFull(i.learningLanguage)}.` : ''}`
    : '';

// Round 2: an example Kai gives is always new. The model sees what it must not repeat and names the examples it gives.
const newExamples = (i: Spoken & { avoid?: string[] }) =>
  `\nExample sentences: every example sentence you give must be new. ${i.avoid?.length ? `Never give one of these again, and not the same sentence with a word or two changed (use another situation and other words):\n${i.avoid.map((e) => `- ${e.replaceAll('*', '')}`).join('\n')}` : 'Make it your own.'}\nAlso give "examples": every full example sentence in ${i.learningLanguage} that your lines contain, as plain text (no ** and no emoji), in order. An empty list when your lines have none.`;

export function claudeUseItJudge(apiKey: string, fetchFn: Fetch = fetch): UseItJudge {
  const ask = asker(apiKey, fetchFn);
  return {
    check: (i) =>
      ask(
        `A learner who speaks ${inFull(i.nativeLanguage)} is learning ${inFull(i.learningLanguage)}. They wrote one sentence to practice the word "${i.word}" (${i.translation}):\n"${i.sentence}"\nJudge it kindly. "good" is true when the word is used correctly and the sentence can be understood (small mistakes are fine).\n${INFORMAL_YOU} ${SAFE_KAI}\nAnswer as Kai, a friendly tutor, in ${spoken(i)}: 1 to 4 very short lines, each starting with one emoji, key words in **bold**. If good: praise, then one tip or a more natural way to say it. If not: say what is wrong and how to fix it. If the text is not a try at a sentence but a request (for an example, for help, for the meaning), in any language: do not judge it and do not call it wrong. "good" is false; give what they asked for (a request for an example gets one new example sentence with the word) and invite them to write their own sentence.\nIf good, also give "followUp": one very short question (at most 6 words, in ${spoken(i)}) the learner might ask next about this word or your tip, like "Why “le”?". Otherwise null.${i.chat === 'target' ? ` Also give "followUpTranslation": that question in ${inFull(i.nativeLanguage)} (null with no followUp).` : ''}${alsoTranslated(i)}${newExamples(i)}\nAnswer with JSON only: {"good": boolean, "lines": string[], "followUp": string | null${i.chat === 'target' ? ', "followUpTranslation": string | null, "translations": string[]' : ''}, "examples": string[]}`,
        UseItSchema,
      ),
    // Build 12 (Hamid, 2026-12-09, item 99): not strict. Fine or a tiny slip: "Great!", nothing else. A real grammar
    // problem: one short line with the fix in bold (`tip`), and the whole sentence said right (`fix`, for an older app).
    short: (i) =>
      ask(
        `A learner who speaks ${inFull(i.nativeLanguage)} is learning ${inFull(i.learningLanguage)}. On a practice card they made one sentence with the word "${i.word}" (${i.translation}):\n"${i.sentence}"\nJudge it as Kai, a friendly tutor who is NOT strict. The goal is that the learner uses the word, not a perfect sentence.\n"good" is false only when the text is empty, does not use the word (or a form of it), or cannot be understood. Everything else is good.\n${INFORMAL_YOU} ${SAFE_KAI}\nFirst decide: is there a REAL grammar problem? A real problem is a wrong verb form or tense, a wrong word order, a missing or wrong word that a native speaker would clearly hear as a mistake, or the word used with the wrong meaning. NOT a problem (a tiny slip, say nothing about it): capital letters, punctuation, accents, a small typo, style, or a sentence that is right but could sound more natural.\nYour answer has two parts, shown apart: "verdict" is the feedback line, and "tip" is a small box under it that is shown only when it is really needed. Everything you write is in ${spoken(i)}.\n"verdict" is always there and reads well alone. It is short praise, at most 3 words, with one emoji at the end: "Great! 👍", "Amazing! 🎉", "Well done! 👏" (not always the same one). Only when the sentence is poor ("good" is false, or it is very hard to follow) it is one kind line that starts with "Next time, " and says the one thing to do, at most 8 words, like "Next time, use the word in your sentence 🙂". It never names a grammar mistake: that is the tip's job.\n"tip" is null most of the time. Give one only when it is really needed: there is a real problem. Then it is ONE short line, to the point, at most 10 words, that names the fix of the most important problem only, with the right words and the wrong words in **bold**, like "Use **were**, not **was**." (the words of the sentence stay in ${i.learningLanguage}). Never two tips, never a lesson, never a tip about style. When you are not sure the tip is needed, it is null.\n"fix" goes with the tip: the whole sentence said right, in ${i.learningLanguage}, as close to theirs as possible. With no tip it is null.\nWhen "good" is false: "tip" and "fix" are null.\nAnswer with JSON only: {"good": boolean, "verdict": string, "tip": string | null, "fix": string | null}`,
        ShortVerdictSchema,
      ),
  };
}

// The learner's word plan: the next decks for their goal.
export function claudeDeckPlanner(apiKey: string, fetchFn: Fetch = fetch): DeckPlanner {
  const ask = asker(apiKey, fetchFn, false, CONTENT_MODEL);
  return { plan: (i) => ask(planPrompt(i, promptLanguage(i.learningLanguage), promptLanguage(i.nativeLanguage)), PlanSchema) };
}

// Kai's onboarding script in another language. One call per language, ever (the route keeps the result).
const ScriptAnswer = zod.object({ lines: zod.record(zod.string(), zod.string()) });
export function claudeScriptTranslator(apiKey: string, fetchFn: Fetch = fetch): ScriptTranslator {
  const ask = asker(apiKey, fetchFn, true, CONTENT_MODEL);
  return {
    translate: async (language, english) => {
      const first = (await ask(`Translate these short lines of a friendly language-learning app into ${inFull(language)}. They are said by Kai, a small friendly character, to a learner. Keep them short, warm and natural, as a native speaker would write them. ${INFORMAL_YOU}\nRules: keep every key exactly as it is. Keep every emoji. Keep every place holder in { } (like {name}, {language}, {word}, {count}) exactly as written: they are filled in later. Keep the ** marks around the same words (bold). Keys that start with "idea:" are short topic names for a word list.\n${JSON.stringify(english)}\nAnswer with JSON only: {"lines": { ...the same keys, translated values }}`, ScriptAnswer)).lines;
      // The model sometimes drops the ** marks or a place holder of a line (seen with Persian, 2026-12-02). The route
      // refuses a script with one such line, so those lines are asked for once more, alone. A failed second call
      // keeps the first answer.
      const lost = Object.keys(english).filter((key) => typeof first[key] === 'string' && marks(first[key]) !== marks(english[key]!));
      if (lost.length === 0) return first;
      try {
        const again = (
          await ask(
            `Translate these short lines into ${language} again. Your last translation lost marks. Each line MUST keep exactly the same place holders in { } and exactly the same number of ** marks as the English line: put ** ** around the translated word or words that carry the same meaning as the bold English words. Keep every emoji and every key.\n${JSON.stringify(Object.fromEntries(lost.map((key) => [key, english[key]])))}\nAnswer with JSON only: {"lines": { ...the same keys, translated values }}`,
            ScriptAnswer,
          )
        ).lines;
        return { ...first, ...Object.fromEntries(lost.filter((key) => typeof again[key] === 'string' && marks(again[key]) === marks(english[key]!)).map((key) => [key, again[key]!])) };
      } catch {
        return first;
      }
    },
  };
}

// Kai answers one question about a word (after Use it). Short, in the learner's own language.
export function claudeWordAsker(apiKey: string, fetchFn: Fetch = fetch): WordAsker {
  const ask = asker(apiKey, fetchFn);
  return {
    ask: (i) =>
      ask(
        `A learner who speaks ${inFull(i.nativeLanguage)} is learning ${inFull(i.learningLanguage)}. They practice the word "${i.word}" (${i.translation}).${i.sentence ? `\nThey wrote: "${i.sentence}"` : ''}\nThey ask: "${i.question}"\n${INFORMAL_YOU} ${SAFE_KAI}\nAnswer as Kai, a friendly tutor, in ${spoken(i)}: 1 to 3 very short lines, key words in **bold**, an example in ${i.learningLanguage} when it helps. Only help with language learning; if the question is about something else, say so kindly in one line.${alsoTranslated(i)}${newExamples(i)}\nAnswer with JSON only: {"lines": string[]${i.chat === 'target' ? ', "translations": string[]' : ''}, "examples": string[]}`,
        AskSchema,
      ),
  };
}

export function claudeLanguageChecker(apiKey: string, fetchFn: Fetch = fetch): LanguageChecker {
  const ask = asker(apiKey, fetchFn);
  return { check: (text) => ask(checkLanguagePrompt(text), LanguageCheckSchema) };
}

// Kai reads typed text in a Kai chat: Haiku 5.5 (the learner waits, so speed over depth), 8 s.
const KAI_MODEL = 'claude-haiku-5-5';
const KAI_TIMEOUT_MS = 8_000;
const KAI_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['onScript', 'answer', 'lines'],
  properties: { onScript: { type: 'boolean' }, answer: { type: 'string' }, lines: { type: 'array', items: { type: 'string' } } },
};
// With translations: the chat is in the learned language, so each line also comes in the learner's own language.
const KAI_SCHEMA_TRANSLATED = { ...KAI_SCHEMA, required: [...KAI_SCHEMA.required, 'translations'], properties: { ...KAI_SCHEMA.properties, translations: { type: 'array', items: { type: 'string' } } } };
const KAI_SYSTEM =
  'You are Kai, the friendly tutor in a language-learning app (Lockwords), in an onboarding chat. Speak as yourself (I, me), never about "Kai". You read one message the learner typed and decide if it answers the current question. If it does, return onScript true and the answer. If it does not (a question, small talk, anything else), return onScript false and 1 or 2 very short lines (each under 120 characters) that answer them kindly, each with one emoji, key words in **bold**, in the language the chat is in (named below). Never ask a new question and never change the subject of the chat: the app asks its own question again after your lines.' +
  ` ${INFORMAL_YOU} ${SAFE_KAI}`;
const KAI_ANSWER: Record<string, string> = {
  name: 'the name only (for "I am Maya" → "Maya"); Kai asked their name to greet them',
  language: '"native" if they want to chat in the first option, "target" for the second option',
  topic: 'the topic they want words for, in their words',
  ready: '"practice" if they want to practice now, "wordsFirst" if they want to see the words first',
  proposed: 'nothing: every message is off the script here (Kai just showed their first deck of 10 words; they tap Generate to make it)',
  generating: 'nothing: every message is off the script here (Kai is making their first 10 words right now; it takes a few seconds)',
  drawing: 'nothing: every message is off the script here. Their first 10 words are ready and Kai is drawing a picture for each word right now (about half a minute). Kai invited them to use the wait: answer a language question helpfully, correct a sentence they wrote, practice with them, or say something about yourself',
};

export function claudeKaiReplier(apiKey: string, fetchFn: Fetch = fetch): KaiReplier {
  return {
    reply: async (i) => {
      const translated = i.chat === 'target';
      // The profile keeps a code ("es") for a listed language and the typed name for any other.
      const [L, N] = [i.learningLanguage, i.nativeLanguage].map((saved) => inFull(listedLanguage(saved)?.name ?? saved));
      const prompt = `Learner: speaks ${inFull(i.nativeLanguage)}, learning ${inFull(i.learningLanguage)}${i.name ? `, name ${i.name}` : ''}.${i.name ? `\n${nameRule(i.name)}` : ''}
Current step: ${i.step}. An on-script answer is ${KAI_ANSWER[i.step]}.
Options on screen: ${i.options.length ? i.options.map((o) => `"${o}"`).join(', ') : 'none'}.
${translated ? `The chat is in ${L}: write your lines in ${L}, in simple words a beginner can read. Also give "translations": the same lines in ${N}, one for each line, in the same order, plain text without **. ${taughtWordRule(L ?? i.learningLanguage)}` : `The chat is in ${N}: write your lines in ${N}.`}
They typed: "${i.text}"`;
      const res = await fetchFn('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({
          model: KAI_MODEL,
          max_tokens: 1000,
          system: KAI_SYSTEM,
          messages: [{ role: 'user', content: prompt }],
          output_config: { effort: 'low', format: { type: 'json_schema', schema: translated ? KAI_SCHEMA_TRANSLATED : KAI_SCHEMA } },
        }),
        signal: AbortSignal.timeout(KAI_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`model answered ${res.status}`);
      const body = (await res.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] };
      if (body.stop_reason === 'refusal') throw new Error('model refused');
      const text = body.content?.find((c) => c.type === 'text')?.text ?? '';
      const r = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as { onScript: boolean; answer: string; lines: string[]; translations?: string[] };
      return checkReply(i.step, r.onScript ? { onScript: true, answer: r.answer } : { onScript: false, lines: r.lines, ...(translated ? { translations: r.translations } : {}) });
    },
  };
}

// 20 seconds in all, as two tries of 10: a normal answer takes 2 to 5 seconds, and in the real-AI check about one call
// in twenty stalled on the network. A second try answers in time; one long wait would not.
const KAI_TRY_MS = 10_000;
const KAI_TRIES = 2;
const MIN_TRY_MS = 1500; // less than this is not worth a call

// One turn of the New words chat. Returns the model's JSON as it is: src/kai/chat.ts checks the shape and asks once more if it is wrong.
// Low effort and no thinking (`between_tools` is how this model turns it off): the learner is waiting, and the answer is a few short lines.
export function claudeKaiChat(apiKey: string, fetchFn: Fetch = fetch): KaiChat {
  async function call(system: string, user: string, ms: number): Promise<string> {
    const res = await fetchFn('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 2000, thinking: { type: 'between_tools' }, output_config: { effort: 'low' }, system, messages: [{ role: 'user', content: user }] }),
      signal: AbortSignal.timeout(ms),
    });
    if (!res.ok) throw new Error(`model answered ${res.status}`);
    const body = (await res.json()) as { content?: { type: string; text?: string }[] };
    return body.content?.find((c) => c.type === 'text')?.text ?? '';
  }
  return {
    async answer(ctx, deadline = Date.now() + KAI_TRY_MS * KAI_TRIES) {
      const { system, user } = buildKaiPrompt(ctx);
      let text: string;
      for (let attempt = 1; ; attempt++) {
        const left = deadline - Date.now();
        if (left < MIN_TRY_MS) throw new Error('no time left for the model');
        try {
          text = await call(system, user, Math.min(KAI_TRY_MS, left));
          break;
        } catch (e) {
          if (attempt >= KAI_TRIES) throw e;
        }
      }
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start < 0 || end < start) return null; // not JSON: a wrong shape, the service asks once more
      try {
        return JSON.parse(text.slice(start, end + 1)) as unknown;
      } catch {
        return null;
      }
    },
  };
}
