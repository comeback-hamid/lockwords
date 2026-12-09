import { render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import CommitScreen from '@/app/onboarding/commit';
import { colors, type } from '@/theme/theme';

// Figma V3 O14b (6062:15795): the block centered on the screen, 44 pt sides, Kai 156 tall, 12 pt between the parts,
// options as Quiz options (17 pt semibold, 54 tall).
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));
jest.mock('@/onboarding/commitment', () => ({ saveCommitment: jest.fn(async () => {}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockKaiSize: number[] = [];
jest.mock('@/kai/kai', () => ({
  Kai: ({ size }: { size: number }) => {
    mockKaiSize.push(size);
    return null;
  },
}));

const flat = (s: unknown): ViewStyle & TextStyle => StyleSheet.flatten(s as StyleProp<ViewStyle & TextStyle>) ?? {};

test('O14b layout follows Figma', async () => {
  await render(<CommitScreen />);
  const root = flat(screen.getByTestId('commit-root').props.style);
  expect(root.justifyContent).toBe('center');
  expect(root.paddingHorizontal).toBe(44);
  expect(root.gap).toBe(12);
  // The Kai box is 28 wide for 20 tall: 218 wide = 156 tall.
  expect(Math.round((mockKaiSize.at(-1)! * 20) / 28)).toBe(156);
  const picked = screen.getByRole('radio', { checked: true });
  expect(flat(picked.props.style).minHeight).toBe(54);
  const label = flat(screen.getByText('🔥 10 days · Strong').props.style);
  expect(label.fontSize).toBe(type.button.fontSize);
  expect(label.color).toBe(colors.greenText);
});
