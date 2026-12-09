import { useFrameCallback } from 'react-native-reanimated';

/**
 * Calls `onFrame` on the UI thread once per screen frame while it is on. `dt` is the time since the frame before, in ms.
 * A file of its own because Jest has no frames: jest.setup.tsx swaps it for one that never runs
 * (Kai's moves are plain functions, tested in __tests__/kai-engine.test.ts).
 */
export function useFrames(onFrame: (dt: number) => void): { setActive(on: boolean): void } {
  return useFrameCallback((info) => {
    'worklet';
    onFrame(Math.min(info.timeSincePreviousFrame ?? 1000 / 60, 50));
  }, false);
}
