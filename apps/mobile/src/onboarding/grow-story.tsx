import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { useT, type TextKey } from '@/i18n';
import { GROW, GROW_LAST, GrowArt } from '@/onboarding/grow/grow-art';
import { colorAt, layerOpacity, sample, type GrowText } from '@/onboarding/grow/lottie';
import { type } from '@/theme/theme';

// Intro card 4, "Words grow like plants": Hamid's "How a word grows" (2026-12-12, docs/design/lockwords-grow.json,
// replaces #364's drawing). A seed in a pot; the first review waters it, then day 3, 1 week and 1 month make it grow,
// until a full bloom: the word stays. The art is the design's own Lottie file, played by `GrowArt` (60 fps, 12 s,
// once when the card shows, again on a tap). Its lettering is outlined English, so the line on top and the six labels
// under the stages are app text here (src/i18n: in the learner's language, right to left where it is), each placed
// where the design has it and moved by the design's own keyframes on the same clock. Reduce Motion: the last frame
// (full bloom) and its line at once. Playing never changes a word's review state.

const LINES: TextKey[] = ['onboarding.intro.grow.seed', 'onboarding.intro.grow.dayOne', 'onboarding.intro.grow.dayThree', 'onboarding.intro.grow.week', 'onboarding.intro.grow.month', 'onboarding.intro.grow.mastered'];
export const PLANT_TIMES: TextKey[] = ['onboarding.intro.time.new', 'onboarding.intro.time.day', 'onboarding.intro.time.threeDays', 'onboarding.intro.time.week', 'onboarding.intro.time.month', 'onboarding.intro.time.mastered'];

const msAt = (frame: number) => Math.round((frame * 1000) / GROW.fr);
const MARKER_MS = GROW.markers.map(msAt);
// How long each line stays before the next (the design's markers; the last one stays).
export const STEP_MS = MARKER_MS.slice(1).map((ms, i) => ms - MARKER_MS[i]!);
const PLAY_MS = msAt(GROW_LAST);

// The design's lettering, measured from its outlines (units of the 360-wide art): the height of a capital letter and
// the line it stands on. A capital is about 0.72 of the font size in Mona Sans; in a line 1.25 times the font size,
// the letters stand about 1.02 font sizes under the line's top.
const CAP = 0.72;
const BASELINE = 1.02;
const capOf = (text: GrowText) => -text.box[1]!;
const CAPTION_SIZE = capOf(GROW.captions[0]!) / CAP;
const LABEL_SIZE = capOf(GROW.labels[0]!) / CAP;
const restY = (text: GrowText) => sample(text.ks.p, text.op - 1)[1]!;
const LABEL_WIDTH = (GROW.w / GROW.labels.length) * 1.05; // a label may be a little wider than its stage
const CAPTION_SIDE = 20; // room left and right of the line

// How many lines a label may take: one for each word, two at most. With more lines than words, iOS breaks a long
// word inside itself ("Dominada / s", b20 check) instead of making it smaller. Scripts that write no spaces between
// words (Chinese, Japanese, Thai, …) may break anywhere, so they keep two lines.
const NO_SPACES = /[\u0E00-\u0EFF\u1000-\u109F\u1780-\u17FF\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF]/;
export function labelLines(text: string): number {
  if (NO_SPACES.test(text)) return 2;
  return Math.min(2, text.trim().split(/\s+/).length);
}

export function GrowStory({ active }: { active: boolean }) {
  const t = useT();
  const still = useReduceMotion();
  const frame = useSharedValue(still ? GROW_LAST : 0);
  const [played, setStep] = useState(0);
  const [run, setRun] = useState(0); // a tap plays it again
  const [width, setWidth] = useState(GROW.w);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const clear = () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
    clear();
    cancelAnimation(frame);
    if (still) {
      frame.set(GROW_LAST);
      return clear;
    }
    frame.set(0);
    timers.current.push(setTimeout(() => setStep(0), 0));
    if (active) {
      frame.set(withTiming(GROW_LAST, { duration: PLAY_MS, easing: Easing.linear }));
      MARKER_MS.slice(1).forEach((ms, i) => timers.current.push(setTimeout(() => setStep(i + 1), ms)));
    }
    return clear;
  }, [active, still, run, frame]);

  const step = still ? LINES.length - 1 : played;
  const replay = useCallback(() => {
    setStep(0);
    setRun((n) => n + 1);
  }, []);
  const onLayout = useCallback((e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width)), []);
  const k = width / GROW.w;

  return (
    <View testID="intro-plants" onLayout={onLayout} style={styles.root} accessible accessibilityRole="image" accessibilityLabel={t('onboarding.intro.plantsSpoken')}>
      <Pressable testID="grow-scene" onPress={replay}>
        <GrowArt frame={frame} width={width} step={step} />
        <Caption text={GROW.captions[step]!} frame={frame} k={k}>
          {t(LINES[step]!)}
        </Caption>
        {PLANT_TIMES.map((key, i) => (
          <Label key={key} text={GROW.labels[i]!} k={k} at={i < step ? 'past' : i === step ? 'lit' : 'next'} lit={i === step} marker={GROW.markers[i]!}>
            {t(key)}
          </Label>
        ))}
      </Pressable>
    </View>
  );
}

// The line on top: it fades and rises with the design's caption layer. Its first line stands where the design's does.
function Caption({ text, frame, k, children }: { text: GrowText; frame: SharedValue<number>; k: number; children: string }) {
  const rest = restY(text);
  const size = CAPTION_SIZE * k;
  const motion = useAnimatedStyle(() => {
    const f = frame.get();
    const at = Math.min(f, text.op - 1); // a line held after its time stays as it ended
    return { opacity: layerOpacity(text.ks, at), transform: [{ translateY: (sample(text.ks.p, at)[1]! - rest) * k }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.caption, { top: rest * k - BASELINE * size, paddingHorizontal: CAPTION_SIDE * k }, motion]}>
      <Text testID="grow-caption" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.2} style={[type.bodyStrong, styles.center, { fontSize: size, lineHeight: size * 1.25, color: colorAt(text.color, 0) }]}>
        {children}
      </Text>
    </Animated.View>
  );
}

// A label under a stage, in the design's colors: grey before its stage, green on it, darker after it.
function Label({ text, k, at, lit, marker, children }: { text: GrowText; k: number; at: 'next' | 'lit' | 'past'; lit: boolean; marker: number; children: string }) {
  const x = sample(text.ks.p, 0)[0]!;
  const y = restY(text);
  const size = LABEL_SIZE * k;
  const color = colorAt(text.color, at === 'next' ? 0 : at === 'lit' ? marker + 30 : GROW_LAST); // the design's color at that time
  return (
    <View pointerEvents="none" style={[styles.label, { left: (x - LABEL_WIDTH / 2) * k, width: LABEL_WIDTH * k, top: y * k - BASELINE * size }]}>
      <Text testID="intro-plant-time" accessibilityState={{ selected: lit }} aria-selected={lit} numberOfLines={labelLines(children)} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.2} style={[lit ? type.tabActive : type.tab, styles.center, { fontSize: size, lineHeight: size * 1.25, color }]}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%', maxWidth: GROW.w, alignSelf: 'center' },
  caption: { position: 'absolute', left: 0, right: 0 },
  label: { position: 'absolute', alignItems: 'center' },
  center: { textAlign: 'center' },
});
