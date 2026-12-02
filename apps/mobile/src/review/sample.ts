import type { Direction, ReviewCard, SwipeResult } from '@/api/client';
import type { CheckResult, ReviewHome, Round, RoundItem } from '@/review/types';

// Sample data for the V2 review routes (docs/v2/contract.md, section 5), kept in memory.
// Only a dev build started with EXPO_PUBLIC_REVIEW_SAMPLE=1 uses it (src/api/client.ts), to look at the screens
// before stream B2's routes are in `v2`. TODO(B2): delete this file when the real routes are there.
const WORDS: [word: string, translation: string, example: string, exampleTranslation: string][] = [
  ['leave a tip', 'dejar propina', 'On your trip to Toronto, leave a tip of 15%.', 'En tu viaje a Toronto, deja un 15 % de propina.'],
  ['follow up', 'dar seguimiento', 'I will follow up with the client after the meeting.', 'Daré seguimiento al cliente después de la reunión.'],
  ['deadline', 'fecha límite', 'The deadline for the report is Friday.', 'La fecha límite del informe es el viernes.'],
  ['book a table', 'reservar una mesa', 'Let’s book a table for eight.', 'Reservemos una mesa para las ocho.'],
  ['run late', 'ir con retraso', 'Sorry, I am running late today.', 'Perdón, hoy voy con retraso.'],
  ['the bill', 'la cuenta', 'Could we have the bill, please?', '¿Nos trae la cuenta, por favor?'],
  ['figure out', 'resolver', 'We need to figure out the next step.', 'Tenemos que resolver el siguiente paso.'],
  ['on the house', 'cortesía de la casa', 'Dessert is on the house tonight.', 'El postre es cortesía de la casa esta noche.'],
];
const card = (i: number, stage = 0): ReviewCard => {
  const [word, translation, example, exampleTranslation] = WORDS[i % WORDS.length]!;
  return { id: `sample-${i}`, deckId: 'sample-deck', deckTopic: 'Eating out', word, translation, example, exampleTranslation, stage, canUseIt: true };
};
const asCard = (c: ReviewCard): RoundItem => ({ kind: 'card', card: c });

function firstRound(): RoundItem[] {
  const cards = WORDS.map((_, i) => card(i, i > 5 ? 2 : 0));
  const items = cards.map(asCard);
  // At most one check in every five items.
  items.splice(2, 0, { kind: 'check', card: card(1, 2), check: { id: 'sample-q1', cardId: 'sample-1', type: 'gap', prompt: 'I will ______ with the client after the meeting.', options: ['follow up', 'give up'], answer: 0, optionsIn: 'target' } });
  items.splice(7, 0, { kind: 'check', card: card(2, 2), check: { id: 'sample-q2', cardId: 'sample-2', type: 'meaning', prompt: 'What does it mean?', word: 'deadline', options: ['reunión', 'fecha límite', 'sueldo'], answer: 1, optionsIn: 'native' } });
  return items;
}

let left = firstRound();
let history: RoundItem[] = [];
let moreGiven = 0;
let widgetCardOpen = true;
const take = (match: (item: RoundItem) => boolean) => {
  const at = left.findIndex(match);
  if (at < 0) throw new Error('not_due');
  history.push(...left.splice(at, 1));
};

export const sample = {
  async home(): Promise<ReviewHome> {
    const cards = left.flatMap((i) => (i.kind === 'card' ? [i.card] : []));
    const newCount = cards.filter((c) => c.stage === 0).length;
    return { newCount, dueCount: left.length - newCount, fromDeckTitle: newCount ? 'Eating out' : null, widgetCardOpen };
  },
  async round(): Promise<Round> {
    return { items: [...left], canLearnMore: left.length === 0 && moreGiven < 2 };
  },
  async swipe(id: string, direction: Direction): Promise<SwipeResult> {
    take((i) => i.kind === 'card' && i.card.id === id);
    return { id, stage: direction === 'hard' ? 1 : 2, known: direction === 'too_easy', hard: direction === 'hard', backInDays: direction === 'too_easy' ? null : direction === 'hard' ? 1 : 3, again: false };
  },
  async answer(id: string, choice: number | null): Promise<CheckResult> {
    const item = left.find((i) => i.kind === 'check' && i.check.id === id);
    take((i) => i === item);
    return { correct: choice === null || item?.kind !== 'check' ? null : choice === item.check.answer, stage: 2 };
  },
  async undo(): Promise<ReviewCard> {
    const last = history.pop();
    if (!last) throw new Error('nothing_to_undo');
    left = [last, ...left];
    return (last.kind === 'card' ? last.card : undefined) as ReviewCard;
  },
  async more(count: number): Promise<Round> {
    moreGiven += 1;
    history = [];
    left = Array.from({ length: count }, (_, i) => asCard({ ...card(i + 3), id: `sample-more-${moreGiven}-${i}` }));
    return { items: [...left], canLearnMore: false };
  },
  async closeWidgetCard(): Promise<void> {
    widgetCardOpen = false;
  },
};
