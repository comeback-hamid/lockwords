import { render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { ChatBubble } from '@/components/chat/chat-bubble';
import { KaiHeader } from '@/components/chat/kai-header';

// Figma V3 Kai chat header (6061:6937, O10 6062:10749) and Chat / Kai (6006:282).
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockKaiSize: number[] = [];
jest.mock('@/kai/kai', () => ({
  Kai: ({ size }: { size: number }) => {
    mockKaiSize.push(size);
    return null;
  },
}));

const flat = (s: unknown): ViewStyle & TextStyle => StyleSheet.flatten(s as StyleProp<ViewStyle & TextStyle>) ?? {};

test('the chat header is 96 tall with an 84 pt Kai; back and the switch sit level with Kai', async () => {
  await render(<KaiHeader right={null} />);
  expect(flat(screen.getByTestId('kai-header').props.style).height).toBe(96);
  // The Kai box is 28 wide for 20 tall.
  expect(Math.round((mockKaiSize.at(-1)! * 20) / 28)).toBe(84);
  const back = flat(screen.getByRole('button', { name: 'Back' }).props.style);
  expect(back.top).toBe(26); // the 24 pt arrow at y 36, in a 44 pt hit area
  expect(back.left).toBe(6); // the arrow at x 16
});

// Build 12 feedback, item 86 (Hamid, 2026-12-09): the divider is back between the line and its translation.
// Build 23 (Hamid, 2026-12-13): one language at a time; the line between the two is gone with the second line.
test('a Kai bubble with the switch on shows only its translation', async () => {
  await render(<ChatBubble from="kai" text="¡Hola **Maya**!" translation="Hi Maya!" showTranslation />);
  expect(screen.getByText('Hi Maya!')).toBeTruthy();
  expect(screen.queryByTestId('translation-divider')).toBeNull();
  const bubble = flat(screen.getByLabelText('Kai: ¡Hola Maya!').props.style);
  expect(bubble.gap).toBe(4);
  expect(bubble.paddingVertical).toBe(12);
  expect(bubble.borderTopLeftRadius).toBe(6);
  expect(bubble.borderRadius).toBe(18);
});
