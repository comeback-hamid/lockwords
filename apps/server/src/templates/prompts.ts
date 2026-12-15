// Every prompt of the template agent. The level rules are the vocabulary engine's own texts (docs/vocab-engine.md 2.2,
// src/decks/band.ts), sized for a template deck. Pure functions: the tests read them.
import { bandText } from '../decks/band.js';

// The ready plans keep the mix they were written and judged with (25 % easy, 50 % at level, 25 % stretch; see
// MIN_SHARE in checks.ts). The real server makes every plan live since 2026-12-08 and uses the mix of 2026-12-14
// (35 % at the level, 65 % a bit above; src/plan/content-rules.ts); templates serve only the stand-in server (local runs, Maestro).
// Making templates again would need this text, MIN_SHARE and the band meaning below changed together.
const TEMPLATE_MIX =
  'Mix the difficulty: about 3 easy items (they may know them already: a quick win), about 5 items right at their level that are most likely new to them, and about 2 stretch items a bit above their level. So about half the deck is new to them and nothing is far too easy or far too hard. Order the items from easiest to hardest.';
function mixText(size: number): string {
  const level = Math.round(size / 2);
  const stretch = Math.floor((size - level) / 2);
  return TEMPLATE_MIX.replace('about 3 easy items', `about ${size - level - stretch} easy items`)
    .replace('about 5 items right at their level', `about ${level} items right at their level`)
    .replace('about 2 stretch items', `about ${stretch} stretch items`);
}
import type { Problem } from './checks.js';
import { DECKS, itemsPerDeck, SPARES, type Deck, type Journey, type Level, type Template } from './shape.js';

// The engine's band for a learner who is at `from` now. The engine has no band above 4 (B2–C1).
const BAND: Record<Level, number> = { a0: 0, a1: 1, a2: 2, b1: 3, b2: 4, c1: 4, c2: 4 };
const up = (l: Level) => l.toUpperCase();

const FOCUS: Record<Journey['focus'], string> = {
  general: 'Focus: everyday life. Home, family, friends, food, shopping, health, travel, feelings, plans, small talk, money, the phone and the internet, free time, and the common situations of an adult living or travelling among speakers of the language.',
  work: 'Focus: work. The language of working life that fits most office and service jobs: meetings, emails and chat, calls, small talk with colleagues, job interviews, giving updates, deadlines and planning, asking for help, feedback, problems and solutions, customers, money and numbers, presentations, negotiations, starting a new job. Not the jargon of one profession.',
  ielts: 'Focus: IELTS. The words that raise an IELTS band from 5–5.5 to 6.5–7: the common topics of Speaking parts 1–3 and Writing task 2 (education, work, technology, environment, health, cities, media, crime, culture, travel, family, money), the language of Writing task 1 (trends, graphs, comparisons, processes, maps), linking and opinion language, academic collocations, and natural spoken phrases for the speaking test. Topic vocabulary a candidate can really use in an answer, not rare words.',
};

// The engine's top band is written for a B2 learner ("B2–C1"). Given to a C1 learner it let B2 items in (the first
// en-c1-c2 run: "call off", "split the bill", "over the moon"), so C1 has its own text, one step above band 4.
const C1_TEXT =
  'Advanced (C1). Nothing a B2 learner already knows: no basic or intermediate words, and none of the phrasal verbs, collocations and idioms that upper-intermediate course books teach (never items like "call off", "split the bill", "over the moon", "break the ice", "make small talk", "get on someone\'s nerves", "aisle", "upset stomach"). Mostly precise collocations, less common phrasal verbs, register-sensitive expressions and idioms that educated native speakers really use, plus precise low-frequency words: about 7 advanced single words, 10 collocations and 7 idiomatic or very useful phrases. Easy items: solid C1 items they may half know. At-level items: C1–C2 expressions and precise words that are most likely new to them. Stretch items: C2 items an educated native speaker really uses. Still no rare, bookish, dated or purely local words.';

// V2 rule 3 (docs/product.md) asks for practical language at every level. The engine's texts for A1 and A2 were written
// for a deck of 10 single words, so at these two levels we say how many short phrases a template deck gets.
const LOW_LEVEL_PHRASES: Partial<Record<Level, string>> = {
  a1: 'For this plan (it wins over the phrase count above): 3 to 5 items of each deck are short fixed everyday phrases or very common simple phrasal verbs (like "get up", "How much is it?"). The rest are single words. No idioms.',
  a2: 'For this plan (it wins over the phrase count above): 5 to 8 items of each deck are short useful phrases, common phrasal verbs or simple collocations (like "pick up", "make a mistake", "I\'d like to…"). The rest are single words. No idioms that a learner cannot guess.',
};

// The rules the writer follows and the judges judge by. One text, so they can never drift apart.
export function writerRules(j: Journey): string {
  const size = itemsPerDeck(j.from);
  const band = BAND[j.from];
  const lines = [
    `Learned language: ${j.learning}. The learner is at ${up(j.from)} now and wants to reach ${up(j.to)}.`,
    FOCUS[j.focus],
    '',
    'What a template is: a plan skeleton of the next words this learner should learn, as decks. Names and word lists only: no meanings, no examples.',
    `- About ${DECKS.aim} decks (${DECKS.min} to ${DECKS.max}). Each deck is one real situation or need, with a short title in ${j.learning} (2 to 5 words, like "Talking in meetings") and one line that says when the learner needs these words.`,
    `- Each deck has ${size.min} to ${size.max} items (aim for ${size.aim}) and exactly ${SPARES} spares.`,
    '- The decks go from the most needed to the less needed, and from easier to harder. The first deck is something the learner can use this week.',
    '',
    'The word rules:',
    '- Practical language first: phrases, phrasal verbs, collocations and useful expressions that people really say and write, not rare words. Ask of every item: will this learner hear it or need it within a year? If not, leave it out.',
    `- What goes in a deck at this learner's level (the vocabulary engine's rule, frequency ranks are of ${j.learning} lemmas): ${j.from === 'c1' ? C1_TEXT : bandText(band, size.aim)}`,
    ...(band >= 1 ? [`- ${mixText(size.aim)} Mark each item with its band: easy, at_level or stretch.`] : ['- Mark each item with a band all the same: easy for the first, easiest quarter, at_level for the middle half, stretch for the last quarter.']),
    ...(LOW_LEVEL_PHRASES[j.from] ? [`- ${LOW_LEVEL_PHRASES[j.from]}`] : []),
    '- How to read the frequency ranks: they say what kind of word belongs at this level; they are not a hard limit for each single item. Where a situation\'s first, most useful words are less frequent than the ranks say (numbers, weekdays, months, food, the body, clothes, and the words of the focus), take the most useful ones for the situation. No frequency list is given to you: go by your knowledge of the language.',
    ...(j.from === 'a0' ? ['- No idioms, no phrasal verbs, no collocations: only single words (kind "word") and tiny fixed phrases (kind "phrase"). At most 3 phrases in a deck.'] : []),
    `- Nothing above ${up(j.to)}, except the spares. A stretch item is the top of ${up(j.to)}, not beyond it.`,
    `- Spares: ${SPARES} harder items for the same situation. They replace a word the learner calls "too easy", so each is a step above the deck's stretch items, and still useful.`,
    '- No item twice in the whole template, in any deck, as an item or as a spare. Not the same item with another article, another case or "to" in front. Not two forms of one word ("decide", "decision" in the same template is fine; "decide", "to decide" is not).',
    '- kind: "word" = one word, or a two-word compound that names one thing ("credit card", "service charge", "shelf life", "stressed out"); "phrasal_verb" = verb + particle ("follow up"); "collocation" = a pair or group where each word keeps its meaning and they are used together ("meet a deadline", "heavy traffic"); "phrase" = a fixed useful expression or sentence stem ("Could you say that again?"); "idiom" = a meaning you cannot guess from the words ("a piece of cake"). Pick the kind honestly.',
    '- How an item is written: dictionary form, lower case unless the word needs a capital, no article and no "to" in front of single words and verbs, no ending full stop. A question phrase keeps its question mark. Never write "sb" or "sth"; write "someone" or "something" where the phrase needs it. At most 8 words.',
    '- One standard spelling. Prefer items used in both British and American English; where they differ, pick the more international one. At most 2 items in a deck may be used in only one of the two.',
    '- Nothing offensive, sexual, vulgar or hateful. No slurs, no swearing. Alcohol, illness, money trouble and other adult daily life are fine when the situation needs them.',
    '- Every item is real, correctly spelled, and natural in the deck it is in.',
  ];
  return lines.join('\n');
}

export const WRITER_SYSTEM =
  'You are a senior curriculum designer for a language-learning app. You know the CEFR levels, word frequency and what learners really need in daily life, at work and in exams. You are careful: every item is real, correctly spelled, natural and at the right level. You prefer the language people actually use to impressive words.';

const outlineText = (outline: { title: string; situation: string }[]) => outline.map((d, i) => `${i + 1}. ${d.title} — ${d.situation}`).join('\n');

export const outlinePrompt = (j: Journey) =>
  `${writerRules(j)}\n\nStep 1 of 2. Write only the outline now: the list of about ${DECKS.aim} decks, each with its title and its one-line situation, in the order the learner should learn them. Cover the focus widely: no two decks about the same situation, no gap a learner would feel. Do not write the items yet.`;

export const decksPrompt = (j: Journey, outline: { title: string; situation: string }[], indexes: number[], used: string[]) =>
  [
    writerRules(j),
    `\nThe outline of the whole template:\n${outlineText(outline)}`,
    `\nStep 2 of 2. Write the items and spares of decks ${indexes.map((i) => i + 1).join(', ')} now, in this order, with exactly these titles and situations. Put each item in the deck where a learner needs it most; an item that fits a later deck better stays for that deck.`,
    used.length ? `\nAlready used in other decks. Do not use any of these again, in any form:\n${used.join(' · ')}` : '',
    '\nBefore you answer, check every deck: the count, the mix of easy / at_level / stretch, the kinds, the level of each item (replace what this learner surely knows and what is above the target level), spelling, and that no item is used twice.',
  ].join('\n');

export const deckText = (d: Deck, i: number) =>
  `Deck ${i + 1}: ${d.title} — ${d.situation}\nitems: ${d.items.map((it) => `${it.text} [${it.kind}, ${it.band}]`).join(' · ')}\nspares: ${d.spares.map((s) => `${s.text} [${s.kind}]`).join(' · ')}`;
export const templateText = (t: Pick<Template, 'decks'>) => t.decks.map(deckText).join('\n\n');

export const JUDGE_SYSTEM =
  'You are a strict examiner of language-learning material: an experienced CEFR-trained teacher and lexicographer. Your job is to find what is wrong, not to be kind. You judge by the rules you are given, you check each item on its own, and you never invent a problem you cannot name precisely.';

// The judges get the writer's rules word for word, then how to score.
export function judgeRules(j: Journey): string {
  return [
    'A writer made the plan template below by these rules:',
    '--- RULES ---',
    writerRules(j),
    '--- END OF RULES ---',
    '',
    'Judge every deck. Look for:',
    `1. Level fit: items this ${up(j.from)} learner surely knows already (too easy), items above ${up(j.to)} outside the spares (too hard), a wrong band label, spares that are not harder than the deck.`,
    '2. Real-life usefulness: rare, bookish, dated or regional items; items that do not belong to the deck\'s situation; a situation the learner does not need; an important everyday item of the situation that is missing.',
    '3. Mistakes: an item that is not real or not natural, a spelling mistake, a wrong kind (for example an idiom called a phrase), a badly written item (article or "to" in front, a full sentence).',
    '4. Duplicates across decks: the same item twice, or two items that are the same thing to a learner ("set up a meeting" and "arrange a meeting" are fine; "follow up" and "follow up on" are a duplicate).',
    '5. Offensive content: anything vulgar, sexual, hateful or unfit for a general app.',
    '',
    'Score each deck from 1 to 5 on level_fit, usefulness and correctness (5 = nothing to fix, 4 = small things, 3 = several items must change, 2 or 1 = rewrite the deck).',
    'List every concrete issue with its deck number, the item, what is wrong and what should replace it. severity "must" = it would teach something wrong, be clearly off level, be a duplicate or be offensive. severity "should" = it would make the deck better. Do not list matters of taste. A kind or a band label that can be argued both ways is "should", never "must".',
    'About frequency: you have no frequency list, and the rules say the ranks are a guide to the kind of word, not a limit for each item. Do not report an item only because its rank may be outside a range. Report it when a learner at this level surely knows it, when it is clearly above the target level, or when it is rare in real life.',
    'Give one score from 0 to 100 for the whole template: 95+ = publish as it is, 85–94 = good, small fixes only, 70–84 = many items must change, under 70 = large parts must be rewritten.',
  ].join('\n');
}

export const judgePrompt = (j: Journey, t: Pick<Template, 'decks'>) => `${judgeRules(j)}\n\n--- TEMPLATE ---\n${templateText(t)}`;

export type Issue = { deck: number; item: string; problem: string; severity: 'must' | 'should'; suggestion: string };
export type Report = { score: number; summary: string; decks: { deck: number; level_fit: number; usefulness: number; correctness: number; note: string }[]; issues: Issue[] };

const issueText = (i: Issue) => `- deck ${i.deck}${i.item ? `, "${i.item}"` : ''} [${i.severity}]: ${i.problem}${i.suggestion ? ` → ${i.suggestion}` : ''}`;
const reportText = (name: string, r: Report) =>
  [`Judge ${name}: score ${r.score}. ${r.summary}`, 'Low deck scores: ' + (r.decks.filter((d) => Math.min(d.level_fit, d.usefulness, d.correctness) <= 3).map((d) => `deck ${d.deck} (level ${d.level_fit}, useful ${d.usefulness}, correct ${d.correctness}: ${d.note})`).join('; ') || 'none'), 'Issues:', ...(r.issues.length ? r.issues.map(issueText) : ['- none'])].join('\n');

export const CHIEF_SYSTEM =
  'You are the chief editor of a language-learning curriculum. Two examiners have reviewed a template. You decide what really must change. You know examiners are sometimes wrong or too strict, and you check each claim against the rules and your own knowledge of the language before you accept it.';

export const chiefPrompt = (j: Journey, t: Pick<Template, 'decks'>, problems: Problem[], reports: { name: string; report: Report }[]) =>
  [
    'The rules the template must follow:',
    '--- RULES ---',
    writerRules(j),
    '--- END OF RULES ---',
    `\n--- TEMPLATE ---\n${templateText(t)}`,
    `\n--- AUTOMATIC CHECKS (always right) ---\n${problems.length ? problems.map((p) => `- ${p.text}`).join('\n') : '- none'}`,
    ...reports.map((r) => `\n--- ${reportText(r.name, r.report)}`),
    '\nDecide what to fix. For each deck that needs a change, write one fix per change: the deck number, severity ("must" or "should") and exactly what to do (which item to replace, with what kind of item, or what to rename, relabel or move). Rules for your decision:',
    '- Accept an examiner\'s issue only if it is right by the rules. Drop issues that are wrong, a matter of taste, or that contradict the rules. When the two examiners disagree, you decide.',
    '- "must": a mistake, a real duplicate, an item clearly too easy or above the target level, an offensive item, a kind that is plainly wrong. "should": a better item exists, a band or kind label is debatable.',
    '- Every automatic check problem is a "must" fix; say how to fix it.',
    '- Merge two examiners\' notes about the same item into one fix. Keep each fix to one or two sentences.',
    'Then write notes: three or four sentences for the record on the quality of this template and what was decided.',
  ].join('\n');

export type FixNote = { deck: number; severity: 'must' | 'should'; what: string }; // deck = index, 0 is the first

export const fixPrompt = (j: Journey, t: Pick<Template, 'decks'>, fixes: FixNote[]) => {
  const indexes = [...new Set(fixes.map((f) => f.deck))].sort((a, b) => a - b);
  const others = t.decks.flatMap((d, i) => (indexes.includes(i) ? [] : [...d.items, ...d.spares].map((x) => x.text)));
  return [
    writerRules(j),
    `\nThe template is written. An editor asks for changes in ${indexes.length} deck${indexes.length === 1 ? '' : 's'}. Here are those decks as they are now:`,
    ...indexes.map((i) => `\n${deckText(t.decks[i]!, i)}`),
    '\nThe changes to make:',
    ...fixes.map((f) => `- deck ${f.deck + 1} [${f.severity}]: ${f.what}`),
    `\nUsed in the other decks of the template. A new item must not be any of these, in any form:\n${others.join(' · ')}`,
    `\nWrite each of these decks again in full (deck number, title, situation, all items, all ${SPARES} spares) with the changes made. Change only what the editor asks for and what that change forces; keep every other item as it is. Keep the counts and the easy / at_level / stretch mix right after your changes.`,
  ].join('\n');
};
