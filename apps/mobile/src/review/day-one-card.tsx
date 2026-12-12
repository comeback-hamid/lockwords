import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { useT, type TextKey } from '@/i18n';
import { Flame } from '@/review/round-top';
import { useSwipe } from '@/review/use-swipe';
import { TAPE, WashiTape } from '@/review/washi-tape';
import { card as cardTokens, colors, lift, radius, space, terra, type } from '@/theme/theme';

// The streak card after the very first round (V3, Figma O14; docs/product.md 7.0 "After the first round"): only the
// flame, the number and "Day 1 done!", with this week's row. The flame grows in and sways; the number counts up 0 → 1.
// "Swipe to continue" sits under the card. A swipe in any direction, or a tap, goes on (`onGoOn`).
// It takes the place of the round card of that round (`RoundEnd.dayOne`); the falling confetti is the round screen's.
// As in Figma O14 (walkthrough 2026-12-08, #7): the washi tape strip on the card's top edge (it leaves with the card)
// and no bar under the flame. Build 12 (item 97): no still confetti picture any more (it looked frozen); the round
// screen's long falling confetti plays, with the celebration sound.
const FLAME = 132;
const DAY = 30;
const RISE = 24; // points
const TAPE_MIDDLE = 11; // points below the card's top (Figma O14)
const COUNT_MS = 700; // the number waits this long, then turns from 0 to 1
const animate = process.env.NODE_ENV !== 'test'; // Jest sees the end state at once
const WEEK: TextKey[] = ['onboarding.dayOne.mon', 'onboarding.dayOne.tue', 'onboarding.dayOne.wed', 'onboarding.dayOne.thu', 'onboarding.dayOne.fri', 'onboarding.dayOne.sat', 'onboarding.dayOne.sun'];
// Today's place in a week that starts on Monday.
export const weekdayIndex = (now: Date) => (now.getDay() + 6) % 7;

// b20: the first goal ever shows it as its celebration card, with the promise line (`line`).
export function DayOneCard({ onGoOn, line, testID = 'round-card' }: { onGoOn(): void; line?: string; testID?: string }) {
  const t = useT();
  const still = useReduceMotion() || !animate;
  const [n, setN] = useState(still ? 1 : 0);
  const [today] = useState(() => weekdayIndex(new Date()));
  const lead = useSharedValue(0);
  const grow = useSharedValue(still ? 1 : 0.4);
  const sway = useSharedValue(0);
  const rise = useSharedValue(0); // the new number rises into place
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (still) return;
    grow.set(withSpring(1, { damping: 9, stiffness: 140 }));
    sway.set(withDelay(500, withRepeat(withSequence(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }), withTiming(-1, { duration: 900, easing: Easing.inOut(Easing.sin) })), -1, true)));
    const count = setTimeout(() => {
      setN(1);
      rise.set(RISE);
      rise.set(withSpring(0, { damping: 10, stiffness: 160 }));
    }, COUNT_MS);
    return () => clearTimeout(count);
  }, [still, grow, sway, rise]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const flameStyle = useAnimatedStyle(() => ({ transform: [{ scale: grow.get() }, { rotate: `${sway.get() * 3}deg` }] }));
  const numberStyle = useAnimatedStyle(() => ({ transform: [{ translateY: rise.get() }], opacity: 1 - Math.abs(rise.get()) / (RISE * 2) }));
  const { pan, cardStyle } = useSwipe({ enabled: true, lead, onSwipe: () => (timer.current = setTimeout(onGoOn, cardTokens.flyMs)) });
  return (
    <>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.card, cardStyle]}>
          <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={line ? `${t('onboarding.dayOne.title')} ${line} ${t('onboarding.dayOne.swipe')}` : t('onboarding.dayOne.spoken')} onPress={onGoOn} style={styles.inner}>
            <View testID="day-one-card" style={styles.middle}>
              <Animated.View testID="day-one-flame" style={flameStyle}>
                <Flame size={FLAME} />
              </Animated.View>
              <Animated.View style={numberStyle}>
                <Text testID="day-one-number" style={[type.display, styles.number]}>
                  {n}
                </Text>
              </Animated.View>
              <Text accessibilityRole="header" style={[type.handTitle, styles.title]}>
                {t('onboarding.dayOne.title')}
              </Text>
              {line ? <Text style={[type.callout, styles.line]}>{line}</Text> : null}
              <View style={styles.week}>
                {WEEK.map((key, i) => (
                  <View key={key} testID={`day-one-day-${i}`} style={styles.day}>
                    <View testID={i === today ? 'day-one-today' : undefined} style={[styles.dot, i === today && styles.dotToday]}>
                      {i === today ? <Flame size={DAY / 2} /> : null}
                    </View>
                    <Text style={[type.labelTag, styles.muted]}>{t(key)}</Text>
                  </View>
                ))}
              </View>
            </View>
          </Pressable>
          <WashiTape testID="day-one-tape" style={styles.tape} />
        </Animated.View>
      </GestureDetector>
      <Text style={[type.small, styles.swipe]}>{t('onboarding.dayOne.swipe')}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.card, backgroundColor: colors.surface, ...lift, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  inner: { flex: 1, padding: space[24], alignItems: 'center', justifyContent: 'center' },
  middle: { alignItems: 'center', gap: space[8] },
  // Figma O14: the tape's middle is 11 points below the card's top, centered, turned 4°.
  tape: { position: 'absolute', top: TAPE_MIDDLE - TAPE.height / 2, alignSelf: 'center', transform: [{ rotate: '4deg' }] },
  number: { color: colors.streak },
  title: { color: colors.greenText, textAlign: 'center' },
  week: { flexDirection: 'row', gap: space[8], marginTop: space[8] },
  day: { alignItems: 'center', gap: space[4] },
  dot: { width: DAY, height: DAY, borderRadius: DAY / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chip },
  dotToday: { borderWidth: 2, borderColor: terra.terracotta, backgroundColor: terra.soft },
  muted: { color: colors.muted },
  line: { color: colors.text, textAlign: 'center', maxWidth: 280 },
  swipe: { position: 'absolute', bottom: -space[48], alignSelf: 'center', color: colors.text },
});
