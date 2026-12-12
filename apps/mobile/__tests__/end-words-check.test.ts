import { sessionWords } from '@/practice/end-words';
import type { Done } from '@/review/rounds';

// b20 integrated check (2026-12-12): on the simulator the first session's "You planted 9 words" left out "my word 2",
// the word of the first quick check. The check's item was made before the word was swiped, so its card still said
// "not planted", and the check's answer then counted as the word's last state. A word planted by its swipe stays
// planted on the card, whatever a quick check on it in the same session says (specs/review/mobile, "Planted words card").
test('a new word with a quick check after its swipe is still in the planted list', () => {
  const log: Done[] = [
    { key: 'a', cardId: 'w1', kind: 'new', word: 'my word 1', before: { stage: 0, planted: false }, after: { stage: 0, planted: true } },
    { key: 'b', cardId: 'w2', kind: 'new', word: 'my word 2', before: { stage: 0, planted: false }, after: { stage: 0, planted: true } },
    { key: 'c', cardId: 'w2', kind: 'practice', right: true, word: 'my word 2', before: { stage: 0, planted: false }, after: { stage: 0, planted: false } },
  ];
  const { planted, watered } = sessionWords(log, 's1');
  expect(planted.map((w) => w.word)).toEqual(['my word 1', 'my word 2']);
  expect(watered).toEqual([]);
});

test('a quick check whose answer has not come back yet does not take the word off the planted list', () => {
  const log: Done[] = [
    { key: 'b', cardId: 'w2', kind: 'new', word: 'my word 2', before: { stage: 0, planted: false }, after: { stage: 0, planted: true } },
    { key: 'c', cardId: 'w2', kind: 'practice', right: true, word: 'my word 2', before: { stage: 0, planted: false } },
  ];
  expect(sessionWords(log, 's1').planted.map((w) => w.word)).toEqual(['my word 2']);
});

test('a new word the server did not plant stays off the list', () => {
  const log: Done[] = [{ key: 'b', cardId: 'w2', kind: 'new', word: 'my word 2', before: { stage: 0, planted: false }, after: { stage: 0, planted: false } }];
  expect(sessionWords(log, 's1').planted).toEqual([]);
});
