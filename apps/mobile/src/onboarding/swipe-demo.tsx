import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { useT } from '@/i18n';
import { colors, levelColors, lift, radius, space, type } from '@/theme/theme';

import { INTRO_CARD } from './sample-word';

// Intro card 4 (Figma O0d): a flashcard that moves by itself, in a loop. It swipes right and shows GOT IT,
// comes back, swipes left and shows HARD, comes back (docs/v2/behavior.md, "Intro cards").
// Reduce Motion: the card stands still.
const OUT_MS = 650;
const HOLD_MS = 1100;
const BACK_MS = 450;
const REST_MS = 500;
const SHIFT = 64; // how far the card goes to each side
const TILT = 7; // degrees

export function SwipeDemo() {
  const t = useT();
  const still = useReduceMotion();
  const side = useSharedValue(0); // -1 = left (Hard), 0 = middle, 1 = right (Got it)

  useEffect(() => {
    if (still) {
      side.set(0);
      return;
    }
    const ease = { easing: Easing.inOut(Easing.cubic) };
    const to = (value: number) => withSequence(withDelay(REST_MS, withTiming(value, { duration: OUT_MS, ...ease })), withDelay(HOLD_MS, withTiming(0, { duration: BACK_MS, ...ease })));
    side.set(withRepeat(withSequence(to(1), to(-1)), -1));
    return () => cancelAnimation(side);
  }, [still, side]);

  const card = useAnimatedStyle(() => ({ transform: [{ translateX: side.get() * SHIFT }, { rotate: `${side.get() * TILT}deg` }] }));
  const gotIt = useAnimatedStyle(() => ({ opacity: interpolate(side.get(), [0.15, 0.8], [0, 1], 'clamp') }));
  const hard = useAnimatedStyle(() => ({ opacity: interpolate(side.get(), [-0.8, -0.15], [1, 0], 'clamp') }));

  return (
    <View testID="swipe-demo" style={styles.stage} accessible accessibilityLabel={t('onboarding.intro.swipeSpoken')}>
      <View style={[styles.card, styles.under2]} />
      <View style={[styles.card, styles.under1]} />
      <Animated.View style={[styles.card, styles.top, card]}>
        <View style={styles.picture}>
          <View style={styles.tag}>
            <Text style={[type.caption, styles.tagText]}>{INTRO_CARD.deck}</Text>
          </View>
          <Icon name="food" size={24} color={colors.greenText} />
        </View>
        <View style={styles.front}>
          <View style={styles.wordRow}>
            <View style={styles.square} />
            <LangText style={[type.title, styles.word]}>{INTRO_CARD.word}</LangText>
          </View>
          <Text style={[type.labelTag, styles.flip]}>{t('review.card.tapToFlip')}</Text>
        </View>
        <Animated.View testID="demo-stamp-got-it" style={[styles.stamp, styles.stampGotIt, gotIt]}>
          <Text style={[type.headline, styles.stampWord, styles.green]}>{t('onboarding.intro.gotIt')}</Text>
          <Text style={[type.labelTag, styles.green]}>{t('onboarding.intro.gotItNote')}</Text>
        </Animated.View>
        <Animated.View testID="demo-stamp-hard" style={[styles.stamp, styles.stampHard, hard]}>
          <Text style={[type.headline, styles.stampWord, styles.red]}>{t('onboarding.intro.hard')}</Text>
          <Text style={[type.labelTag, styles.red, styles.center]}>{t('onboarding.intro.hardNote')}</Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const CARD_W = 236;
const CARD_H = 330;

const styles = StyleSheet.create({
  stage: { height: CARD_H + space[24], alignItems: 'center', justifyContent: 'flex-start' },
  card: { position: 'absolute', top: 0, width: CARD_W, height: CARD_H, borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider },
  under1: { top: 8, transform: [{ scale: 0.96 }] },
  under2: { top: 16, transform: [{ scale: 0.92 }] },
  top: { overflow: 'hidden', ...lift, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  picture: { height: '46%', backgroundColor: colors.greenBg, alignItems: 'center', justifyContent: 'center' },
  tag: { position: 'absolute', top: space[12], left: space[12], paddingHorizontal: space[8], paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider },
  tagText: { color: colors.text2 },
  front: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[24], paddingHorizontal: space[16] },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  square: { width: 14, height: 14, borderRadius: 3, backgroundColor: levelColors[0], borderWidth: 1, borderColor: colors.divider },
  word: { color: colors.text },
  flip: { color: colors.subtle },
  stamp: { position: 'absolute', top: '30%', alignSelf: 'center', alignItems: 'center', paddingHorizontal: space[16], paddingVertical: space[8], borderWidth: 2, borderRadius: radius.badge, backgroundColor: colors.surface, maxWidth: CARD_W - space[24] },
  stampGotIt: { borderColor: colors.know, transform: [{ rotate: '6deg' }] },
  stampHard: { borderColor: colors.hard, transform: [{ rotate: '-6deg' }] },
  stampWord: { fontFamily: type.stamp.fontFamily, letterSpacing: 1.2 },
  green: { color: colors.know },
  red: { color: colors.hard },
  center: { textAlign: 'center' },
});
