import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';

import SPEC from './kai-spec.json';

// Guide 2.2, "sizes": under 48 pt Kai is the head only, the 32-unit avatar with its own small moves (the Figma rule).
// Today that is the 28 pt mark next to the name on the welcome screen. The size is Kai's `size` (the guide's rows use
// the app's sizes: the coach at 52 and the small Decks bar at 64 are the full figure).
export const KAI_AVATAR_UNDER = 48;
export const kaiAvatarFor = (size: number) => size < KAI_AVATAR_UNDER;

const AV = SPEC.avatar;
const BLINK = AV.moves.blink;
const PRESS = AV.moves.press;
const q = (svg: string) => svg.replace(/'/g, '"');
const doc = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${q(inner)}</svg>`;
// The eyes are their own layer, so they can blink; everything else is one picture.
const EYES = /<ellipse data-a='eye[LR]'[^>]*\/>/g;
const HEAD = doc(AV.svg.replace(EYES, ''));
const EYES_ONLY = doc((AV.svg.match(EYES) ?? []).join(''));
const EYE_Y = AV.pivots.eyeL[1] / 32; // the eyes squash around their own middle

/**
 * The small Kai head. It blinks every 3 to 6 s (eyes to 10% and back) and shrinks to 0.94 under a finger.
 * `still` (Reduce Motion, tests): no blink. It keeps the box of a full Kai of the same size, so no layout moves.
 */
export function KaiAvatar({ size, still }: { size: number; still: boolean }) {
  const height = Math.round((size * 20) / 28);
  const blink = useSharedValue(1);
  const press = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      t = setTimeout(() => {
        blink.set(withSequence(withTiming(0.1, { duration: BLINK.closeMs }), withTiming(1, { duration: BLINK.openMs })));
        next();
      }, BLINK.everyMs[0] + Math.random() * (BLINK.everyMs[1] - BLINK.everyMs[0]));
    };
    next();
    return () => clearTimeout(t);
  }, [still, blink]);
  const eyes = useAnimatedStyle(() => ({ transformOrigin: [height / 2, EYE_Y * height, 0], transform: [{ scaleY: blink.get() }] }));
  const whole = useAnimatedStyle(() => ({ transform: [{ scale: press.get() }] }));
  const down = () => !still && press.set(withTiming(PRESS.scale, { duration: PRESS.downMs }));
  const up = () => !still && press.set(withTiming(1, { duration: PRESS.upMs, easing: Easing.back(1.7) }));
  return (
    <View testID="kai-avatar" style={[styles.box, { width: size, height }]} onTouchStart={down} onTouchEnd={up} onTouchCancel={up}>
      <Animated.View style={[{ width: height, height }, whole]}>
        <SvgXml xml={HEAD} width={height} height={height} />
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, eyes]}>
          <SvgXml xml={EYES_ONLY} width={height} height={height} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
