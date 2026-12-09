import { kaiStillForTests } from '@/kai/still-for-tests';

// Android e2e (2026-12-08): Maestro on Android waits for the screen to rest before and after each tap, and lists every
// view with its place on screen. The V3 Kai moves its layers all the time, so every tap waited 1 to 4 minutes.
// A dev build can hold Kai still for the flows: EXPO_PUBLIC_KAI_STILL=1 in apps/mobile/.env.local.
test('a dev build with EXPO_PUBLIC_KAI_STILL=1 holds Kai still', () => {
  expect(kaiStillForTests('1', true)).toBe(true);
});

test('never in a release build, whatever the setting', () => {
  expect(kaiStillForTests('1', false)).toBe(false);
});

test('a dev build without the setting moves Kai as usual', () => {
  expect(kaiStillForTests(undefined, true)).toBe(false);
  expect(kaiStillForTests('0', true)).toBe(false);
});
