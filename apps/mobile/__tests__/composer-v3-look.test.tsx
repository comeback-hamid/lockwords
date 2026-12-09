import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Composer } from '@/components/chat/composer';
import { colors } from '@/theme/theme';

jest.mock('@/auth/boot', () => ({ api: { transcribe: jest.fn() } }));

// Figma V3 composer (K1 6062:14386, used by every chat): no line over it, a white box 48 tall with round ends
// (radius 24), the placeholder in ink/tertiary, and the mic as a plain icon (no gray circle behind it).
test('the composer: no line over it, a round 48 box, a plain mic, a tertiary placeholder', async () => {
  await render(<Composer placeholder="Ask Kai or add a word…" onSend={jest.fn()} />);
  const input = screen.getByLabelText('Message');
  expect(input.props.placeholderTextColor).toBe(colors.muted);
  let box = input.parent;
  while (box && StyleSheet.flatten(box.props.style)?.borderRadius === undefined) box = box.parent;
  expect(StyleSheet.flatten(box!.props.style)).toMatchObject({ minHeight: 48, borderRadius: 24 });
  const bar = box!.parent!;
  expect(StyleSheet.flatten(bar.props.style).borderTopWidth ?? 0).toBe(0);
  const mic = screen.getByRole('button', { name: 'Voice message' });
  expect(StyleSheet.flatten(mic.props.style).backgroundColor).toBeUndefined();
});
