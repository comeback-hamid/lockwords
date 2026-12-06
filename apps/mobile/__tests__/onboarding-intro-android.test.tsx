import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { SwipeDemo } from '@/onboarding/swipe-demo';

// Android has no lock screen widgets: the HARD stamp on intro card 4 says "home screen" there, as the stamp on the
// real card (review.stamp.hardNoteHome) and the tutorial's Hard step (#159) do (found on the round-4 Android run,
// 2026-12-05).
const all = { includeHiddenElements: true };

test('Android: the intro HARD stamp says home screen', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await render(<SwipeDemo />);
  expect(screen.getByText('MORE REVIEW · ON YOUR HOME SCREEN', all)).toBeTruthy();
  expect(screen.queryByText('MORE REVIEW · ON YOUR LOCK SCREEN', all)).toBeNull();
});

test('iOS: the intro HARD stamp still says lock screen', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await render(<SwipeDemo />);
  expect(screen.getByText('MORE REVIEW · ON YOUR LOCK SCREEN', all)).toBeTruthy();
});
