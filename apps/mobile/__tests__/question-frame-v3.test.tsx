import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { QuestionScreen } from '@/components/question-screen';
import { colors, type } from '@/theme/theme';

// Figma V3 O1 to O9 (6062:10232 …): the top bar's track is 6 pt in paper/sunk, the counter is Paper/Caption (13 pt
// Mona Sans, not mono), and the page's sides are 24 pt.
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), canGoBack: () => true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const flat = (s: unknown): ViewStyle & TextStyle => StyleSheet.flatten(s as StyleProp<ViewStyle & TextStyle>) ?? {};

test('the question frame follows Figma V3', async () => {
  await render(
    <QuestionScreen step={1} title="What do you want to learn?" button={{ label: 'Continue', onPress: () => {} }}>
      <Text>x</Text>
    </QuestionScreen>,
  );
  const counter = flat(screen.getByText('1/10').props.style);
  expect(counter.fontFamily).toBe(type.caption.fontFamily);
  expect(counter.fontSize).toBe(13);
  const track = flat(screen.getByTestId('question-progress').props.style);
  expect(track.height).toBe(6);
  expect(track.backgroundColor).toBe(colors.chip);
  expect(flat(screen.getByTestId('question-scroll').props.contentContainerStyle).paddingHorizontal).toBe(24);
  expect(flat(screen.getByTestId('question-footer').props.style).paddingHorizontal).toBe(24);
});
