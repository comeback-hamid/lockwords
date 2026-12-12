import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import { PlantStage } from '@/components/plant-stage';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { useT } from '@/i18n';
import { colors, levelColors, lift, radius, space, type } from '@/theme/theme';
import { byPlace } from '@/widgets/how-to';

import { INTRO_CARD } from './sample-word';

// Intro card 4 (Figma O0d): a flashcard that moves by itself, in a loop. It swipes right and shows GOT IT,
// comes back, swipes left and shows HARD, comes back (docs/v2/behavior.md, "Intro cards").
// Reduce Motion: the card stands still.
const OUT_MS = 650;
const HOLD_MS = 1100;
const BACK_MS = 450;
const REST_MS = 500;
const SHIFT = 32; // how far the card goes to each side (the 300 pt card stays on the screen)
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
      <Animated.View testID="demo-card" style={[styles.card, styles.top, card]}>
        <View style={styles.picture}>
          <Image testID="demo-card-picture" source={CARD_PICTURE} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityElementsHidden importantForAccessibility="no" />
        </View>
        <View style={styles.front}>
          <View style={styles.wordRow}>
            <PlantStage stage={0} size={40} hidden />
            <LangText style={[type.wordXL, styles.word]}>{INTRO_CARD.word}</LangText>
          </View>
          <View style={styles.speaker}>
            <Icon name="speaker" color={colors.text2} />
          </View>
          <Text style={[type.caption, styles.flip]}>{t('onboarding.intro.tapMeaning')}</Text>
        </View>
        <Animated.View testID="demo-stamp-got-it" style={[styles.stamp, styles.stampGotIt, gotIt]}>
          <Text style={[type.stamp, styles.onFill]}>{t('onboarding.intro.gotIt')}</Text>
          <Text style={[type.labelTag, styles.onFill]}>{t('onboarding.intro.gotItNote')}</Text>
        </Animated.View>
        <Animated.View testID="demo-stamp-hard" style={[styles.stamp, styles.stampHard, hard]}>
          <Text style={[type.stamp, styles.onFill]}>{t('onboarding.intro.hard')}</Text>
          {/* The stamp says where hard words show: lock screen (iPhone), home screen (Android), nothing more in a browser. */}
          <Text style={[type.labelTag, styles.onFill, styles.center]}>{t(byPlace({ lock: 'onboarding.intro.hardNote', home: 'onboarding.intro.hardNoteHome', none: 'onboarding.intro.hardNoteWeb' }))}</Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

// The card's paper picture, exported from Figma V3 O0d (the "tip" card). V3 has no deck tag on the card.
// Figma O0d: a big card (about 300 × 440) on two cards, the word in the big word type, filled stamps.
const CARD_PICTURE = require('../../assets/intro/v3-card-tip.jpg');

const CARD_W = 300;
const CARD_H = 440;

const styles = StyleSheet.create({
  stage: { height: CARD_H + space[24], alignItems: 'center', justifyContent: 'flex-start' },
  card: { position: 'absolute', top: 0, width: CARD_W, height: CARD_H, borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider },
  under1: { top: 6, transform: [{ rotate: '-3deg' }] },
  under2: { top: 12, transform: [{ rotate: '3deg' }] },
  top: { overflow: 'hidden', ...lift, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  picture: { height: '56%', backgroundColor: colors.canvas, borderBottomWidth: 1, borderBottomColor: colors.divider },
  front: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[16], paddingHorizontal: space[16] },
  speaker: { width: 32, height: 32, borderRadius: radius.pill, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  square: { width: 14, height: 14, borderRadius: 3, backgroundColor: levelColors[0], borderWidth: 1, borderColor: colors.divider },
  word: { color: colors.text },
  flip: { color: colors.subtle },
  stamp: { position: 'absolute', top: '28%', alignSelf: 'center', alignItems: 'center', paddingHorizontal: space[24], paddingVertical: space[12], borderRadius: radius.control, maxWidth: CARD_W - space[32], ...lift, shadowOpacity: 0.18 },
  stampGotIt: { backgroundColor: colors.know, transform: [{ rotate: '-8deg' }] },
  stampHard: { backgroundColor: colors.hard, transform: [{ rotate: '8deg' }] },
  onFill: { color: colors.white },
  center: { textAlign: 'center' },
});
