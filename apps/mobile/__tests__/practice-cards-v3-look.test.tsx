import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import type { ReviewCard } from '@/api/client';
import { QuickCheckCard } from '@/review/quick-check';
import type { QuickCheck } from '@/review/types';
import { colors } from '@/theme/theme';

// Figma V3 PR6 and PR7 (audit 2026-12-09): Spell it shows the word's picture on top with the tag on it; Make a
// sentence has a tall pressed-in box (no line, no page band), not the chat's one-line composer.
const show = (el: ReactElement) => render(<GestureHandlerRootView>{el}</GestureHandlerRootView>);
const word = { id: 'c1', deckId: 'd1', deckTopic: 'Food', word: 'sal', translation: 'salt', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: true, imageUrl: 'https://pictures.test/sal.png' } as ReviewCard;
const check = (over: Partial<QuickCheck>): QuickCheck => ({ id: 'q1', cardId: 'c1', type: 'spell', prompt: 'sal', word: 'sal', options: [], answer: 0, optionsIn: 'target', ...over });

function Card({ c, card }: { c: QuickCheck; card?: ReviewCard }) {
  const lead = useSharedValue(0);
  return <QuickCheckCard check={c} card={card} role="top" picked={null} lead={lead} onPick={() => {}} onSentence={() => {}} onSkip={() => {}} onGoOn={() => {}} />;
}

test('Spell it: the word picture on top, the tag over it', async () => {
  await show(<Card c={check({})} card={word} />);
  expect(screen.getByTestId('card-picture')).toBeOnTheScreen();
  expect(screen.getByTestId('card-image', { includeHiddenElements: true }).props.source).toEqual([{ uri: 'https://pictures.test/sal.png' }]);
});

test('Spell it with no picture: no picture band', async () => {
  await show(<Card c={check({})} card={{ ...word, imageUrl: null } as ReviewCard} />);
  expect(screen.queryByTestId('card-picture-placeholder')).toBeNull();
});

test('Make a sentence: a tall pressed-in box with no line and no band', async () => {
  await show(<Card c={check({ type: 'sentence', prompt: 'sal' })} card={word} />);
  const box = StyleSheet.flatten(screen.getByTestId('composer-box').props.style);
  expect(box).toMatchObject({ minHeight: 140, borderRadius: 22, borderWidth: 0, backgroundColor: colors.chip });
  const bar = StyleSheet.flatten(screen.getByTestId('composer').props.style) ?? {};
  expect(bar.backgroundColor).toBeUndefined();
  expect(bar.borderTopWidth ?? 0).toBe(0);
});
