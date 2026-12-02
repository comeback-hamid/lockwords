import { render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import { QuickCheckCard } from '@/review/quick-check';
import type { QuickCheck } from '@/review/types';

// Found by the V2 join walk (2026-12-02): the server sends the word itself as the prompt of a "pick the meaning"
// check, and the card showed the word twice (big, and small under it).
const check = (prompt: string): QuickCheck => ({ id: 'q1', cardId: 'c1', type: 'meaning', prompt, word: 'design team', options: ['equipo de diseño', 'equipo de ventas', 'estudio de diseño'], answer: 0, optionsIn: 'native' });

function Card({ prompt }: { prompt: string }) {
  const lead = useSharedValue(0);
  return (
    <GestureHandlerRootView>
      <QuickCheckCard check={check(prompt)} role="top" picked={null} lead={lead} onPick={() => {}} onSkip={() => {}} onGoOn={() => {}} />
    </GestureHandlerRootView>
  );
}

test('a meaning check whose prompt is the word shows the word once', async () => {
  await render(<Card prompt="design team" />);
  expect(screen.getAllByText('design team')).toHaveLength(1);
});

test('a prompt that is not the word is still shown under it', async () => {
  await render(<Card prompt="What does it mean?" />);
  expect(screen.getByText('design team')).toBeOnTheScreen();
  expect(screen.getByText('What does it mean?')).toBeOnTheScreen();
});
