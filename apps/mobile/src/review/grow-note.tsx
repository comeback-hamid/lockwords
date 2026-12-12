import { useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { LangText } from '@/components/lang-text';
import { PlantStage } from '@/components/plant-stage';
import { useT } from '@/i18n';
import { colors, green, lift, radius, space, type } from '@/theme/theme';

// SRS and plant growth (Hamid, 2026-12-09, item 107): "Day 2: the first sprouts appear, with a small grow animation
// when a word moves up a stage." The card has left by the time the server says the word grew (a swipe never waits),
// so a short note shows over the bottom of the stack: "<word> grew", next to the word's plant. Since b20 the plant
// plays the 2.2 garden's grow clip (the plant is watered, then grows one stage: 1.6 s), then holds the new stage.
// The note lasts the clip plus its fades (`GROW_NOTE_MS`). It never takes a touch; a screen reader hears it once.
// Reduce Motion: the new stage's still (WordPlant decides). No sound or tap of its own.
const FADE_MS = 200;
const GROW_CLIP_MS = 1600; // the guide's grow clips (garden-spec.json)
export const GROW_NOTE_MS = GROW_CLIP_MS + 2 * FADE_MS;
const PLANT = 32;

let notes = 0; // each note's clip is its own event, played once

export function GrowNote({ word, stage }: { word: string; stage: number }) {
  const t = useT();
  const [event] = useState(() => ({ id: `grow-note:${++notes}`, action: 'grow' as const, from: Math.max(0, stage - 1) }));
  return (
    <Animated.View testID="grow-note" entering={FadeIn.duration(FADE_MS)} exiting={FadeOut.duration(FADE_MS)} pointerEvents="none" accessible accessibilityRole="alert" accessibilityLiveRegion="polite" accessibilityLabel={t('review.grow.spoken', { word })} style={styles.note}>
      <PlantStage stage={stage} event={event} size={PLANT} hidden testID="grow-note-plant" />
      <LangText numberOfLines={1} style={[type.small, styles.text]}>
        {t('review.grow.note', { word })}
      </LangText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Over the bottom of the card stack (where TAP TO FLIP is), above the cards: the same place as the Too easy note.
  note: { position: 'absolute', bottom: space[16], alignSelf: 'center', zIndex: 10, elevation: 10, flexDirection: 'row', alignItems: 'center', gap: space[8], maxWidth: '86%', paddingLeft: space[8], paddingRight: space[16], paddingVertical: space[4], borderRadius: radius.pill, backgroundColor: colors.surface, ...lift },
  text: { color: green.forest, flexShrink: 1 },
});
