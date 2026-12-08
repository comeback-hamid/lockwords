import { widgetSetupShown } from '@/widgets/how-to';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { GuideVideo } from '@/widgets/guide-video';
import { paper } from '@/theme/theme';

// V3 batch 6 (Figma page 5 note: "On web there is no widget guide and no 'Lock screen widget' row in Profile"):
// a browser has no widgets, so the app shows no widget setup there. Phones keep it.
test('widget setup shows on an iPhone and on Android, never on web', () => {
  expect(widgetSetupShown('ios')).toBe(true);
  expect(widgetSetupShown('android')).toBe(true);
  expect(widgetSetupShown('web')).toBe(false);
});

// V3 (Figma W2a): the iPhone guide page says what the card on Review home says, and each video sits in a paper card.
jest.mock('expo-video', () => ({ useVideoPlayer: () => ({ play: jest.fn(), pause: jest.fn(), addListener: () => ({ remove: jest.fn() }) }), VideoView: () => null, isPictureInPictureSupported: () => true }));

test('a guide video sits in a paper card (W2a), landscape', async () => {
  await render(<GuideVideo kind="lock" />);
  const card = StyleSheet.flatten(screen.getByTestId('guide-card-lock').props.style);
  expect(card.backgroundColor).toBe(paper.sunk);
  expect(card.borderWidth ?? 0).toBe(0);
});
