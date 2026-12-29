// Dev builds only: hold Kai still for the Maestro flows (EXPO_PUBLIC_KAI_STILL=1 in apps/mobile/.env.local).
// Maestro on Android waits for the screen to rest before and after each tap, and lists every view with its place on
// screen. The V3 Kai moves its layers all the time, so the screen never rests and every tap waited 1 to 4 minutes
// (found 2026-12-08, the Android e2e pass). It also holds the first-round tutorial's arrow and card nudge: with them
// each swipe took Maestro 11 to 13 s on the iPhone simulator, and the practice clock ran out (2026-12-24). A release build always moves Kai: the setting is ignored there.
export function kaiStillForTests(setting: string | undefined, dev: boolean): boolean {
  return dev && setting === '1';
}

export const KAI_STILL_FOR_TESTS = kaiStillForTests(process.env.EXPO_PUBLIC_KAI_STILL, __DEV__);
