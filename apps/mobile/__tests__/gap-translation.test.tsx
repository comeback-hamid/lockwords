import { render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import { QuickCheckCard } from '@/review/quick-check';
import type { QuickCheck } from '@/review/types';

// Fill the gap for A0 and A1 (Hamid, 2026-12-14; docs/product.md 7.2): the sentence's translation in the learner's
// own language is under the sentence, smaller, with the gap too. After the answer the gap fills in both lines.
// The server sends `translation` only to a learner at A0 or A1; the app shows it whenever it is there.
const gap = (over: Partial<QuickCheck> = {}): QuickCheck => ({ id: 'q1', cardId: 'c1', type: 'gap', prompt: 'I drink ______ every morning.', options: ['water', 'bread', 'chair'], answer: 0, optionsIn: 'target', ...over });
const LOW = { translation: 'Bebo ______ cada mañana.', translationAnswer: 'agua' };

function Card({ check, picked = null }: { check: QuickCheck; picked?: number | null }) {
  const lead = useSharedValue(0);
  return (
    <GestureHandlerRootView>
      <QuickCheckCard check={check} role="top" picked={picked} lead={lead} onPick={() => {}} onSkip={() => {}} onGoOn={() => {}} />
    </GestureHandlerRootView>
  );
}

test('with a translation: it is under the sentence, with the gap', async () => {
  await render(<Card check={gap(LOW)} />);
  expect(screen.getByTestId('check-sentence')).toHaveTextContent('I drink ______ every morning.');
  expect(screen.getByTestId('check-translation')).toHaveTextContent('Bebo ______ cada mañana.');
});

test('after the answer the gap fills in both lines', async () => {
  await render(<Card check={gap(LOW)} picked={0} />);
  expect(screen.getByTestId('check-sentence')).toHaveTextContent('I drink water every morning.');
  expect(screen.getByTestId('check-translation')).toHaveTextContent('Bebo agua cada mañana.');
});

test('a wrong answer also fills both lines with the right words', async () => {
  await render(<Card check={gap(LOW)} picked={1} />);
  expect(screen.getByTestId('check-sentence')).toHaveTextContent('I drink water every morning.');
  expect(screen.getByTestId('check-translation')).toHaveTextContent('Bebo agua cada mañana.');
});

test('the translation is smaller than the sentence', async () => {
  await render(<Card check={gap(LOW)} />);
  const size = (id: string) => Number([screen.getByTestId(id).props.style].flat(Infinity).reduce((all: object, s: object) => ({ ...all, ...s }), {}).fontSize);
  expect(size('check-translation')).toBeLessThan(size('check-sentence'));
});

test('no translation (B1 and up, an older check, an older server): the card is as before', async () => {
  await render(<Card check={gap()} />);
  expect(screen.getByTestId('check-sentence')).toHaveTextContent('I drink ______ every morning.');
  expect(screen.queryByTestId('check-translation')).toBeNull();
});

test('a translation with no answer for its gap keeps the gap after the answer', async () => {
  await render(<Card check={gap({ translation: 'Bebo ______ cada mañana.' })} picked={0} />);
  expect(screen.getByTestId('check-translation')).toHaveTextContent('Bebo ______ cada mañana.');
});

test('a pick-the-meaning check never shows a translation line', async () => {
  await render(<Card check={gap({ type: 'meaning', word: 'water', prompt: 'water', options: ['agua', 'pan', 'silla'], optionsIn: 'native', ...LOW })} />);
  expect(screen.queryByTestId('check-translation')).toBeNull();
});

test('three options are drawn', async () => {
  await render(<Card check={gap()} />);
  expect(screen.getByTestId('check-option-2')).toBeOnTheScreen();
});
