import type { LevelCode, SkeletonDeck } from './template.js';

// Low-level plans follow a teacher's syllabus (Hamid, 2026-12-13; docs/v2/personalization-traps.md, docs/product.md 7.1).
// His cousin, A1, studies electrical power engineering, asked for words of his major, and got "light bulb" in deck 1.
// "At A0, A1, A2 you have to give them the same template for all users at that level. Personalization has more meaning
// for higher levels." So:
// - A0–A2: the plan starts with the core syllabus of the level, the same topics in the same order for every learner
//   (a language teacher's order). The learner's theme (job, field of study, hobby, exam) is only a light flavour: at most
//   a few late decks of everyday words, never before the core block.
// - B1: a short core block first, then the theme grows.
// - B2 and up: personalization leads (no core block).
// The topics come from the order of our own English templates (A0→A1, A1→A2, A2→B1), which were written and judged
// once for each level (docs/product.md 7.7). Live plans stay live: the writer gets this list, and the code below checks it.

export type Syllabus = {
  topics: readonly string[]; // the core topics, in teaching order (English, any learned language)
  coreFirst: number; // the first this many decks of a plan are core decks: no theme deck before them
  themeMax: number; // at most this many theme decks in a plan of about 40
};

export const SYLLABUS: Partial<Record<LevelCode, Syllabus>> = {
  a0: {
    topics: [
      'hello, goodbye, please and thank you',
      'about me: name, country, age',
      'numbers 1 to 20',
      'my family',
      'food and drink',
      'at home: rooms and things',
      'days and telling the time',
      'simple questions and "I don\'t understand"',
      'colours and simple describing words (big, small, good, bad)',
      'in the shop: prices and paying',
      'places in town and getting there',
      'how I feel',
    ],
    coreFirst: 12,
    themeMax: 2,
  },
  a1: {
    topics: [
      'meeting new people: greetings and about me',
      'numbers, days and time',
      'my family',
      'at home',
      'my daily routine',
      'food and drink',
      'at the café',
      'shopping, prices and paying',
      'asking for directions',
      'bus, train and taxi',
      'friends and describing people',
      'how I feel',
      'the weather and seasons',
      'clothes and colours',
    ],
    coreFirst: 14,
    themeMax: 3,
  },
  a2: {
    topics: [
      'meeting and greeting people, small talk',
      'my daily routine and habits',
      'family and relationships',
      'asking for help politely',
      'cafés and restaurants',
      'making plans with friends',
      'giving your opinion simply',
      'buses, trains and taxis',
      'shopping, paying and prices',
      'phone calls and messages',
      'asking for and giving directions',
      'feeling ill and at the doctor\'s',
      'talking about feelings',
      'talking about the past: what I did',
    ],
    coreFirst: 14,
    themeMax: 5,
  },
  b1: {
    topics: ['talking about experiences and the past', 'plans, arrangements and the future', 'opinions: agreeing and disagreeing', 'problems, complaints and asking for help'],
    coreFirst: 4,
    themeMax: 16,
  },
};

export const isLowLevel = (from: LevelCode) => from === 'a0' || from === 'a1' || from === 'a2';
export const syllabusOf = (from: LevelCode): Syllabus | null => SYLLABUS[from] ?? null;

// The rule the plan writer gets (outline, tailoring). Empty from B2: there GOAL_FIRST leads (src/llm/tailor-plan.ts).
export function syllabusRule(from: LevelCode): string {
  const s = syllabusOf(from);
  if (!s) return '';
  const list = s.topics.map((t, i) => `${i + 1}. ${t}`).join('\n');
  const level = from.toUpperCase();
  if (!isLowLevel(from))
    return `This learner is ${level}. A language teacher starts every ${level} learner with the same core topics, in this order:
${list}
The first ${s.coreFirst} decks are these core topics, for everyone at this level. After them the learner's goal, job or field of study grows: at most ${s.themeMax} theme decks, with words a ${level} learner meets often in that field, never a word of experts.`;
  return `This learner is a beginner (${level}). Personalization must not hurt the plan: a language teacher gives every ${level} learner the same core syllabus, in this order:
${list}
Rules:
- The first ${s.coreFirst} decks are these core topics, in this order, for every learner at this level. The first 2 decks are core topics 1 and 2, whatever the learner typed. The words of a core deck are the everyday words any ${level} learner needs; the learner's job, study or hobby never changes them.
- What the learner typed (goal, job, field of study, hobby, exam, a date) is only a light flavour. Their job comes after the core syllabus: at most ${s.themeMax} theme decks in the whole plan, never before deck ${s.coreFirst + 1}.
- A theme deck uses only everyday words a ${level} learner can learn with a picture and a translation: for a student of electrical engineering "university", "class", "teacher", "study", "exam", "engineer", "electricity", "power"; never "voltage", "circuit breaker", "transformer" or "light bulb". For an exam: "test", "question", "answer", "write", never "band score" or "essay task".
- A near date never skips the core syllabus. A goal such as travel or moving abroad picks which everyday decks come after the core block, not the core block itself.
- Core decks are neutral: no religious, political or culture-only topic unless the learner asked for it, and then only as a late theme deck.
- What the learner typed may be in their own language: read it by its meaning.`;
}

// The order rule in code (the writer may slip). Only decks the writer tagged count: a deck with `core` (1 = the first
// topic) is a core deck, a deck with `theme` was made for the learner's job, study, hobby or exam. A plan with no tags
// (templates, older drafts, stand-ins) is kept as it is. Core decks first, in syllabus order; a theme deck never before
// `coreFirst`; theme decks past `themeMax` are left out. `keepFirst`: deck 1 is a core deck the learner's wish picked
// (src/llm/tailor-plan.ts applyTailoring): it stays first. Pure; never drops a core or everyday deck.
export function placeCore(decks: SkeletonDeck[], from: LevelCode, { keepFirst = false } = {}): SkeletonDeck[] {
  const s = syllabusOf(from);
  if (!s || !decks.some((d) => d.core != null || d.theme != null)) return decks;
  const isCore = (d: SkeletonDeck) => !d.theme && (d.core ?? 0) > 0;
  const head = keepFirst && decks[0] && isCore(decks[0]) ? [decks[0]] : [];
  const rest = decks.slice(head.length);
  const core = rest.filter(isCore).sort((a, b) => a.core! - b.core!);
  const out = [...head, ...core];
  const waiting: SkeletonDeck[] = [];
  let themes = 0;
  const flush = () => {
    while (waiting.length && out.length >= s.coreFirst) out.push(waiting.shift()!);
  };
  for (const deck of rest) {
    if (isCore(deck)) continue;
    if (deck.theme) {
      if (themes >= s.themeMax) continue;
      themes++;
      waiting.push(deck);
    } else out.push(deck);
    flush();
  }
  out.push(...waiting);
  return out;
}

// How many of the first `n` decks are theme decks (the eval and the tests read it).
export const themeShare = (decks: SkeletonDeck[], n: number) => decks.slice(0, n).filter((d) => d.theme).length;
