import { useCallback, useEffect, useRef } from 'react';
import { useWindowDimensions } from 'react-native';
import { usePanGesture } from 'react-native-gesture-handler';
import { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Direction } from '@/api/client';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { KAI_STILL_FOR_TESTS } from '@/kai/still-for-tests';
import { nudgeOffset, type Nudge } from '@/review/nudge';
import { allowedMove, flyTarget, labelStrength, swipeDirection } from '@/review/swipe';
import { NO_PULL, type Pull } from '@/review/swipe-tint';
import { card as cardTokens } from '@/theme/theme';

const GONE = { got_it: 1, hard: 2, too_easy: 3 } as const;
const BACK = { damping: 20, stiffness: 260, mass: 0.6 };
const TILT = 8; // degrees at 200 points (Figma A5: the dragged card)
const BUTTON_FLY_MS = 320; // from a button the card starts at rest, so it gets a little longer to show its label
// The tutorial's nudge, one loop of `tutorial.nudgeEveryMs` (the motion preview of 2026-12-14): a rest, out to the full
// nudge, a little past the start, back to rest. Jest has no frames: there the card stays at rest.
const NUDGE_OUT_MS = 400;
const NUDGE_BACK_MS = 300;
const NUDGE_REST_MS = 2000 - NUDGE_OUT_MS - 2 * NUDGE_BACK_MS;
const moves = process.env.NODE_ENV !== 'test';

// The drag of a card, all on the UI thread: the card follows the finger, and a release past the threshold sends
// it off the screen in the same frame. `onSwipe` (React side) is told at that moment; nothing here waits for it.
// `lead` is shared with the card underneath: how far this drag is (0..1), so it can rise as this one leaves.
// `only`: the one move that counts (the first-round tutorial); any other swipe goes back to its place.
// `allowed`: this card may be swiped now (the tutorial's first step only flips it). It and `only` change while the card
// stays the same, so the gesture reads them from shared values at the moment of the swipe. Changed through the
// gesture's own settings, Android kept the old ones: the first swipe of the tutorial's step 2 was lost (found by the
// Android e2e pass, 2026-12-08).
// `pull` (word cards, V3 R3–R5): the round screen tints the side the card goes to and grays the other hints.
// `leaves` (an answered practice, build 18 item 113): the card flies off this way whatever way the finger went, and
// `pull` is all on that side. `onSwipe` still hears the finger's own direction.
// `nudge` (the first-round tutorial, Figma T1 to T4): every 2 s the card moves a little that way and springs back. It
// stops while a finger is on the card and starts again when it lifts. None with Reduce Motion. It is only the look:
// no tint, no stamp, and the card under it does not rise.
export function useSwipe({ enabled, lead, onSwipe, only = null, allowed = true, pull, leaves = null, nudge = null }: { enabled: boolean; lead: SharedValue<number>; onSwipe(direction: Direction): void; only?: Direction | null; allowed?: boolean; pull?: SharedValue<Pull>; leaves?: Direction | null; nudge?: Nudge | null }) {
  const { width, height } = useWindowDimensions();
  const still = useReduceMotion() || KAI_STILL_FOR_TESTS;
  const n = useSharedValue(0); // the nudge: 0 = at rest, 1 = full
  const nudgeKind = useSharedValue<Nudge | null>(nudge);
  const nudging = enabled && !!nudge && !still && moves;
  const startNudge = useCallback(() => {
    cancelAnimation(n);
    n.set(0);
    if (!nudging) return;
    const ease = Easing.inOut(Easing.cubic);
    n.set(
      withRepeat(
        withSequence(
          withDelay(NUDGE_REST_MS, withTiming(1, { duration: NUDGE_OUT_MS, easing: Easing.out(Easing.cubic) })),
          withTiming(-0.1, { duration: NUDGE_BACK_MS, easing: ease }),
          withTiming(0, { duration: NUDGE_BACK_MS, easing: ease }),
        ),
        -1,
      ),
    );
  }, [n, nudging]);
  useEffect(() => {
    nudgeKind.set(nudge);
    startNudge();
    return () => cancelAnimation(n);
  }, [nudge, nudgeKind, startNudge, n]);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const gone = useSharedValue(0); // 0 = here; else GONE[direction]
  const allow = useSharedValue(allowed);
  const onlyMove = useSharedValue<Direction | null>(only);
  const way = useSharedValue<Direction | null>(leaves);
  useEffect(() => {
    allow.set(allowed);
    onlyMove.set(only);
    way.set(leaves);
  }, [allowed, only, leaves, allow, onlyMove, way]);

  const latest = useRef(onSwipe);
  useEffect(() => {
    latest.current = onSwipe;
  });
  const tell = useCallback((direction: Direction) => latest.current(direction), []);
  // A finger that dragged the card must not also count as a tap when it lifts (the card would flip).
  const dragged = useRef(false);
  const markDragged = useCallback(() => {
    dragged.current = true;
  }, []);
  const touchStart = useCallback(() => {
    dragged.current = false;
  }, []);
  const wasDrag = useCallback(() => dragged.current, []);

  // Sends the card off. Safe to call from React (a button) and from the gesture.
  const flyOff = useCallback(
    (direction: Direction, ms: number = cardTokens.flyMs) => {
      'worklet';
      if (gone.get()) return;
      gone.set(GONE[direction]);
      const to = flyTarget(direction, y.get(), width, height);
      const timing = { duration: ms, easing: Easing.out(Easing.quad) };
      x.set(withTiming(to.x, timing));
      y.set(withTiming(to.y, timing));
    },
    [gone, x, y, width, height],
  );

  const pan = usePanGesture({
    enabled,
    // The card takes the finger after a small move sideways or up. A tap stays a tap (flip, speaker, Use it).
    activeOffsetX: [-10, 10],
    activeOffsetY: -10,
    onBegin: () => {
      'worklet';
      // A finger on the card: the nudge lets go at once, so the card is the finger's.
      cancelAnimation(n);
      n.set(withTiming(0, { duration: 120 }));
      scheduleOnRN(touchStart);
    },
    onActivate: () => {
      'worklet';
      scheduleOnRN(markDragged);
    },
    onUpdate: (e) => {
      'worklet';
      if (gone.get() || !allow.get()) return;
      x.set(e.translationX);
      y.set(e.translationY);
      const s = labelStrength(e.translationX, e.translationY);
      const most = Math.max(s.gotIt, s.hard, s.tooEasy);
      lead.set(most);
      const to = way.get();
      pull?.set(to ? { gotIt: to === 'got_it' ? most : 0, hard: to === 'hard' ? most : 0, tooEasy: to === 'too_easy' ? most : 0 } : s);
    },
    onDeactivate: (e) => {
      'worklet';
      if (gone.get() || !allow.get()) return;
      const direction = e.canceled ? null : allowedMove(swipeDirection(x.get(), y.get(), e.velocityX, e.velocityY), onlyMove.get());
      if (direction) {
        flyOff(way.get() ?? direction);
        scheduleOnRN(tell, direction);
      }
    },
    // Not a swipe (too short, or another gesture took over): back to its place.
    onFinalize: () => {
      'worklet';
      pull?.set(NO_PULL); // the tint goes with the finger, also when the card flies off
      if (gone.get()) return;
      scheduleOnRN(startNudge); // the finger lifted and the card is still here: the invite starts again
      x.set(withSpring(0, BACK));
      y.set(withSpring(0, BACK));
      lead.set(withTiming(0, { duration: 150 }));
    },
  });

  const cardStyle = useAnimatedStyle(() => {
    const k = nudgeOffset(nudgeKind.get(), n.get());
    const moved = [{ translateX: x.get() + k.x }, { translateY: y.get() + k.y }, { rotate: `${(x.get() / 200) * TILT + k.rotate}deg` }];
    // The tap step's turn is 3D. At rest the card has no 3D transform (iOS draws a card with one a little blurry).
    if (k.rotateY === 0) return { transform: moved };
    return { transform: [{ perspective: 900 }, ...moved, { rotateY: `${k.rotateY}deg` }] };
  });
  // Each label's strength: full for the direction the card left in, else by where the finger is.
  const gotItStyle = useAnimatedStyle(() => ({ opacity: gone.get() ? (gone.get() === GONE.got_it ? 1 : 0) : labelStrength(x.get(), y.get()).gotIt }));
  const hardStyle = useAnimatedStyle(() => ({ opacity: gone.get() ? (gone.get() === GONE.hard ? 1 : 0) : labelStrength(x.get(), y.get()).hard }));
  const tooEasyStyle = useAnimatedStyle(() => ({ opacity: gone.get() ? (gone.get() === GONE.too_easy ? 1 : 0) : labelStrength(x.get(), y.get()).tooEasy }));
  // One label for every direction (a quick check: SKIP).
  const anyStyle = useAnimatedStyle(() => {
    const s = labelStrength(x.get(), y.get());
    return { opacity: gone.get() ? 1 : Math.max(s.gotIt, s.hard, s.tooEasy) };
  });

  return { pan, cardStyle, labelStyles: { gotIt: gotItStyle, hard: hardStyle, tooEasy: tooEasyStyle, any: anyStyle }, flyOff, flyFromButton: (direction: Direction) => flyOff(direction, BUTTON_FLY_MS), wasDrag };
}
