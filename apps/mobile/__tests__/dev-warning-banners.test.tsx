import { LogBox } from 'react-native';

// Dev build only: a yellow warning banner sits over the bottom of the screen and takes test taps (the intro's Next,
// the word test's "I don't know any of these"). Library notices we cannot fix are hidden at start.
it('hides the library notices whose banner covers buttons', () => {
  const ignore = jest.spyOn(LogBox, 'ignoreLogs');
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@/app/_layout');
  });
  const hidden = ignore.mock.calls.flatMap(([list]) => list.map(String));
  expect(hidden).toContain('Sending `onAnimatedValueUpdate` with no listeners registered');
  // expo-router reads isFocused() while it draws the root screen (src/app/_layout.tsx has no call of its own).
  expect(hidden.some((m) => m.includes('navigation.isFocused() was called while rendering'))).toBe(true);
  expect(hidden.some((m) => m.includes('Cannot connect to Expo CLI'))).toBe(true);
});
