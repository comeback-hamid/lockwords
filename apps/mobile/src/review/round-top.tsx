import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { api } from '@/auth/boot';
import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { roundFrame } from '@/review/frame';
import { colors, flame, paper, space, type } from '@/theme/theme';

const CHEVRON = ' ›';
const CORNER_ICON = 24;
const EDGE = (roundFrame.controls - CORNER_ICON) / 2; // the room around the icon inside its 44 pt place
const HIDDEN = { accessibilityElementsHidden: true, importantForAccessibility: 'no' } as const;

// The streak days for the flame. Read once per round screen; null = no server (no flame). 0 shows a flame with 0
// (Figma V3 O13a: the first round, before Day 1 is done; product.md "the number counts up 0 → 1").
// It only reads: the round card's `streakToShow` marks the day.
function useStreakDays() {
  const [days, setDays] = useState<number | null>(null);
  useEffect(() => {
    let on = true;
    void Promise.resolve()
      .then(() => api.fetchSummary())
      .then((s) => on && setDays(Math.max(0, s.streakDays ?? 0)))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, []);
  return days;
}

// The flame of Figma's top bar (two colors, 22 × 22). The Day 1 card and the streak card (S1) draw it big (`size`).
export function Flame({ size = roundFrame.flame }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 22 22" {...HIDDEN}>
      <Path d="M11 1.5C12.5 5 17.5 7.5 17.5 13A6.5 6.5 0 0 1 4.5 13C4.5 10 6 8.5 7.5 7.5C7.5 9.5 8.5 10.5 9.5 10.5C9 7 10 4 11 1.5Z" fill={flame.outer} />
      <Path d="M11 10C12 12 14 13 14 15.2A3 3 0 0 1 8 15.2C8 13.5 9.5 12.5 11 10Z" fill={flame.inner} />
    </Svg>
  );
}

type Props = {
  progress: { now: number; max: number };
  // Left of the second row: Undo, or nothing (its place stays, so the deck name does not move).
  undo: ReactNode;
  deck: { id: string; name: string } | null;
  onDeck(id: string): void;
  sound: boolean;
  onSound(on: boolean): void;
  close?: ReactNode;
  // V3 batch 3 (Figma RC, S1): the round card shows only the streak. No progress, Undo, deck or speaker; their room stays.
  bare?: boolean;
};

// V3 top bar of a round (docs/product.md 7.0; Figma component "Review top bar", Sound=On/Off). Row 1: the round's
// progress and the streak flame with its number. Row 2: Undo · "<deck> deck ›" (a quiet link to the deck's word list)
// · the speaker (on = every swipe says the word).
// Build 17, item 108 (Hamid: "Remove the circle around the top-corner speaker, and remove the circle around Undo too,
// so the two corner buttons match"): both are bare icons, 24 pt, in the text color, with no circle; the speaker on the
// card keeps its filled circle, so the two speakers no longer look alike. Each still has 44 × 44 to touch. With no
// circle, the icon itself lines up with the ends of the progress row above (`EDGE`).
export function RoundTop({ progress, undo, deck, onDeck, sound, onSound, close, bare = false }: Props) {
  const t = useT();
  const streak = useStreakDays();
  const share = progress.max ? Math.min(progress.now, progress.max) / progress.max : 0;
  return (
    <View style={styles.top}>
      <View style={styles.row1}>
        {close}
        {bare ? <View style={styles.space} /> : <View testID="round-progress" accessible accessibilityRole="progressbar" accessibilityLabel={t('review.round.progress')} accessibilityValue={{ min: 0, max: progress.max, now: Math.min(progress.now, progress.max) }} style={styles.track}>
          <View style={[styles.fill, { width: `${share * 100}%` }]} />
        </View>}
        {streak !== null ? (
          <View testID="round-streak" accessible accessibilityLabel={t('review.round.streak', { count: streak })} style={styles.streak}>
            <Flame />
            <Text style={[type.bodyStrong, styles.streakText]}>{streak}</Text>
          </View>
        ) : null}
      </View>
      {bare ? <View style={styles.row2} /> : <View style={styles.row2}>
        <View style={styles.side}>{undo}</View>
        {deck ? (
          <Pressable accessibilityRole="link" accessibilityLabel={t('review.round.deckLink', { name: deck.name })} onPress={() => onDeck(deck.id)} hitSlop={8} style={styles.deck}>
            {/* The underline is a line of its own: iOS drew no text underline on this one-line text. */}
            <View style={styles.underline}>
              <LangText numberOfLines={1} style={[type.smallStrong, styles.deckText]}>
                {t('review.round.deckLink', { name: deck.name })}
              </LangText>
            </View>
            <Text style={[type.smallStrong, styles.deckText]}>{CHEVRON}</Text>
          </Pressable>
        ) : (
          <View style={styles.deck} />
        )}
        <View style={[styles.side, styles.sideEnd]}>
          <Pressable accessibilityRole="switch" accessibilityLabel={t('review.round.wordSound')} accessibilityState={{ checked: sound }} onPress={() => onSound(!sound)} style={({ pressed }) => [styles.corner, pressed && styles.pressed]}>
            <Icon name={sound ? 'speaker' : 'mute'} size={CORNER_ICON} color={sound ? colors.text : colors.muted} />
          </Pressable>
        </View>
      </View>}
    </View>
  );
}

// The round's Undo in the second row: a bare icon in a 44 × 44 place to touch, the twin of the speaker.
export function UndoButton({ label, onPress }: { label: string; onPress(): void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={({ pressed }) => [styles.corner, pressed && styles.pressed]}>
      <Icon name="undo" size={CORNER_ICON} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { gap: roundFrame.rowGap },
  row1: { height: roundFrame.streakRow, flexDirection: 'row', alignItems: 'center', gap: space[12] },
  space: { flex: 1 },
  track: { flex: 1, height: roundFrame.track, borderRadius: roundFrame.track / 2, backgroundColor: paper.sunk, overflow: 'hidden' },
  fill: { height: roundFrame.track, minWidth: roundFrame.track, borderRadius: roundFrame.track / 2, backgroundColor: colors.button },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  streakText: { color: colors.streak },
  row2: { height: roundFrame.controls, flexDirection: 'row', alignItems: 'center', zIndex: 3 },
  side: { width: roundFrame.controls + space[8], flexDirection: 'row', marginLeft: -EDGE },
  sideEnd: { justifyContent: 'flex-end', marginLeft: 0, marginRight: -EDGE },
  deck: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  underline: { flexShrink: 1, borderBottomWidth: 1, borderBottomColor: colors.text2 },
  deckText: { color: colors.text2 },
  corner: { width: roundFrame.controls, height: roundFrame.controls, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.5 },
});
