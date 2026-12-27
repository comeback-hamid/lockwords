import type { LevelCode, SkeletonDeck } from './template.js';

// Low-level plans follow a teacher's syllabus (Hamid, 2026-12-13; docs/v2/personalization-traps.md, docs/product.md 7.1).
// His cousin, A1, studies electrical power engineering, asked for words of his major, and got "light bulb" in deck 1.
// "At A0, A1, A2 you have to give them the same template for all users at that level. Personalization has more meaning
// for higher levels." So:
// Changed by Hamid, 2026-12-23: "personalization backfires": people say something about their goal and the whole plan is
// made around it. "You always have to keep 60% of the decks generic." A theme deck is a deck made for what the learner
// told us: goal, job, field of study, hobby, interest or exam. So:
// - A0: nothing is personal. The core syllabus, and no theme deck; only which core topic comes first may follow the learner.
// - A1, A2: the first deck may be personal (everyday words only), then the core syllabus, then a few theme decks.
// - B1: the first deck is personal, then a short core block, then general decks with theme decks among them.
// - B2 and up: the first deck is personal, then general decks with theme decks among them (no core block).
// At every level at most 40% of the decks are theme decks, also when only the start of the plan is counted.
// The topics come from the order of our own English templates (A0→A1, A1→A2, A2→B1), which were written and judged
// once for each level (docs/product.md 7.7). Live plans stay live: the writer gets this list, and the code below checks it.

export type Syllabus = {
  topics: readonly string[]; // the core topics, in teaching order (English, any learned language)
  coreFirst: number; // the first this many decks of a plan are core decks: no theme deck before them
  themeMax: number; // at most this many theme decks in a plan of about 40, the first deck counted
};

export const THEME_SHARE = 0.4; // Hamid, 2026-12-23: never more than 40% of the decks; at least 60% are generic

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
    themeMax: 0,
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
export const personalFirst = (from: LevelCode) => from !== 'a0'; // may the first deck be made for the learner?

const THEME = 'their goal, job, field of study, hobby, interest or exam';

// The rule the plan writer gets (outline, tailoring).
export function syllabusRule(from: LevelCode): string {
  const s = syllabusOf(from);
  const level = from.toUpperCase();
  const themes = `A theme deck is a deck made for what this learner told us: ${THEME}. Every other deck is generic: useful to any ${level} learner, whatever they told us.`;
  const mixed = `At most 16 of 40 decks are theme decks (40%), about 12 is good; at least 24 decks are generic. When the learner told us little, make fewer theme decks. Spread them: after the first deck, never two theme decks in a row.`;
  if (!s)
    return `${themes}
- The first deck is a theme deck: the most personal one.
- ${mixed}
- The generic decks cover the general ${level} vocabulary: opinions and arguments, describing people and character, feelings, relationships, daily life, work and money in general, health, travel, news and society, culture, nature, science and technology for everyone, common idioms and collocations. No generic deck is about the learner's own goal or field.`;
  const list = s.topics.map((t, i) => `${i + 1}. ${t}`).join('\n');
  if (!isLowLevel(from))
    return `This learner is ${level}. A language teacher starts every ${level} learner with the same core topics, in this order:
${list}
- The first deck may be a theme deck. The next ${s.coreFirst} decks are these core topics, for everyone at this level.
- ${themes} A theme deck has words a ${level} learner meets often in that field, never a word of experts.
- ${mixed}`;
  if (!s.themeMax)
    return `This learner knows almost no words yet (${level}). Nothing in this plan is personal: a language teacher gives every ${level} learner the same basic words, in this order:
${list}
Rules:
- The first ${s.coreFirst} decks are these core topics, for every learner at this level. The words of every deck are the everyday words any ${level} learner needs.
- What the learner typed (goal, job, field of study, hobby, exam) never makes a deck and never changes the words of a deck.
- Every deck is neutral: no religious, political or culture-only topic.
- What the learner typed may be in their own language: read it by its meaning.`;
  return `This learner is a beginner (${level}). Personalization must not hurt the plan: a language teacher gives every ${level} learner the same core syllabus, in this order:
${list}
Rules:
- The first deck may be a theme deck. The next ${s.coreFirst} decks are these core topics, in this order, for every learner at this level. The words of a core deck are the everyday words any ${level} learner needs; what the learner told us never changes them.
- ${themes} At most ${s.themeMax} theme decks in the whole plan, the first deck counted; the others never before deck ${s.coreFirst + 2}.
- A theme deck uses only everyday words a ${level} learner can learn with a picture and a translation: for a student of electrical engineering "university", "class", "teacher", "study", "exam", "engineer", "electricity", "power"; never "voltage", "circuit breaker", "transformer" or "light bulb". For an exam: "test", "question", "answer", "write", never "band score" or "essay task".
- Core decks are neutral: no religious, political or culture-only topic unless the learner asked for it, and then only as a late theme deck.
- What the learner typed may be in their own language: read it by its meaning.`;
}

// The order rule in code (the writer may slip). Only decks the writer tagged count: a deck with `core` (1 = the first
// topic) is a core deck, a deck with `theme` was made for what the learner told us. A plan with no tags (templates,
// older drafts, stand-ins) is kept as it is.
// - A theme deck that is first stays first (not at A0). `keepFirst`: a core deck that is first stays first too.
// - Then the core decks in syllabus order, then the rest. No other theme deck before the core block of `coreFirst`.
// - A theme deck is placed only where the plan so far, with it, is at most 40% theme decks; what finds no place, or is
//   past `themeMax`, is left out. So the goal never fills the plan, nor its first weeks.
// Pure; never drops a core or everyday deck.
export function placeCore(decks: SkeletonDeck[], from: LevelCode, { keepFirst = false } = {}): SkeletonDeck[] {
  if (!decks.some((d) => d.core != null || d.theme != null)) return decks;
  const s = syllabusOf(from);
  const themeMax = s?.themeMax ?? Infinity;
  const isCore = (d: SkeletonDeck) => !!s && !d.theme && (d.core ?? 0) > 0;
  const lead = decks[0]!;
  const personal = !!lead.theme && themeMax > 0;
  const head = personal || (keepFirst && isCore(lead)) ? [lead] : [];
  const rest = decks.slice(head.length);
  const out = [...head, ...rest.filter(isCore).sort((a, b) => a.core! - b.core!)];
  const block = s ? s.coreFirst + (personal ? 1 : 0) : 0;
  const waiting = rest.filter((d) => d.theme);
  let themes = personal ? 1 : 0;
  const place = (after: number) => {
    while (waiting.length && out.length >= after && themes < themeMax && themes + 1 <= THEME_SHARE * (out.length + 1)) {
      out.push(waiting.shift()!);
      themes++;
    }
  };
  place(block);
  for (const deck of rest) {
    if (isCore(deck) || deck.theme) continue;
    out.push(deck);
    place(block);
  }
  place(0); // a plan shorter than its core block: the theme decks come last
  return out;
}

// How many of the first `n` decks are theme decks (the eval and the tests read it).
export const themeShare = (decks: SkeletonDeck[], n: number) => decks.slice(0, n).filter((d) => d.theme).length;
