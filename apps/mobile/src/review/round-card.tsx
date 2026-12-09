import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/components/app-text';
import { PlantStage } from '@/components/plant-stage';
import { getLanguage, useT } from '@/i18n';
import { Kai, kaiSizeFor, type KaiState } from '@/kai/kai';
import { DayCounts } from '@/review/day-counts';
import type { RoundEnd } from '@/review/round-store';
import { Flame } from '@/review/round-top';
import { useSwipe } from '@/review/use-swipe';
import { TAPE, WashiTape } from '@/review/washi-tape';
import { card as cardTokens, colors, lift, radius, sky, terra, space, type } from '@/theme/theme';

const KAI = kaiSizeFor(180); // Figma RC: Kai 180 tall
const ICON = 28;
const BIG_FLAME = 120;
const DOT = 30;
const TAPE_MIDDLE = 11; // points below the card's top, as on the Day 1 card (Figma RC, O14)
const HIDDEN = { accessibilityElementsHidden: true, importantForAccessibility: 'no' } as const;

// The round card (V3 batch 3, Figma RC, RC4a, RC4b and S1; docs/product.md 7.0): the last card of every round, the size
// and place of a word card. Kai, "Great job, <name>!" in Kai's hand, and one row: seed "N planted" · drop "N watered"
// (build 12: a side with 0 is left out; the day's last card shows the day's two numbers big, `DayCounts`).
// "Swipe to continue" is under the card (the round screen draws it); a swipe in any direction, or a tap, goes on
// (`onGoOn`). No Undo, progress or speaker here (the top bar shows only the streak). With nothing more today (`kind`
// 'soon' or 'allDone') the title says so, with one short line, and the card cannot be swiped.
// The first round card of a day with a streak (`streakCard`, from 2 days) is the streak card (S1): a big flame, the
// number, "days in a row!" and the week's days.
// The round that used up today's new words (`practiceLine`) has a line that says so (UX review 2026-12-07, #9). Its one
// exit is the same swipe or tap: Figma V3 RC has no button (walkthrough 2026-12-08, #5: a "Done for today" button and
// "Swipe to practice more" were two exits).
// The confetti (and a big celebration's buzz) is the round screen's: it covers the whole screen.
export function RoundCard({ end, onGoOn }: { end: RoundEnd; onGoOn(): void }) {
  const t = useT();
  const lead = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canGo = end.kind === 'more';
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const { pan, cardStyle } = useSwipe({ enabled: canGo, lead, onSwipe: () => (timer.current = setTimeout(onGoOn, cardTokens.flyMs)) });
  const { counts } = end;
  const doneToday = canGo && end.practiceLine;
  const streakCard = canGo && !!end.streakCard && end.streakDays != null;
  const title = end.kind === 'soon' ? t('review.roundCard.soon') : end.kind === 'allDone' ? t('review.roundCard.allDone') : end.name ? t('review.roundCard.greatJobName', { name: end.name }) : t('review.roundCard.greatJob');
  const line = end.kind === 'soon' ? t('review.roundCard.soonLine') : end.kind === 'allDone' ? t('review.roundCard.allDoneLine') : doneToday ? t('review.roundCard.practiceNow') : null;
  // The day's last card counts the day (the server's numbers; the round's own when it has none). Other cards: the round.
  const day = end.kind === 'allDone' ? (end.today ?? { planted: counts.newWords, watered: counts.reviewed }) : { planted: counts.newWords, watered: counts.reviewed };
  const planted = t('review.roundCard.planted', { count: day.planted });
  const watered = t('review.roundCard.watered', { count: day.watered });
  // A screen reader reads the whole card as one line, and the tap is its button.
  const spoken = (streakCard ? [t('review.roundCard.streak', { count: end.streakDays! })] : [title, line, day.planted ? `${day.planted} ${planted}` : null, day.watered ? `${day.watered} ${watered}` : null, end.kind !== 'allDone' && counts.newWords ? t('review.roundCard.seedsLine') : null]).filter(Boolean).join('. ');
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.card, cardStyle]}>
        <Pressable
          testID="round-card"
          accessibilityRole={canGo ? 'button' : undefined}
          accessibilityLabel={canGo ? `${spoken}. ${t('review.roundCard.goOn')}` : spoken}
          disabled={!canGo}
          onPress={onGoOn}
          style={styles.inner}
        >
          {streakCard ? (
            <StreakBody days={end.streakDays!} />
          ) : (
            <>
              <Kai state={roundKai(end, canGo)} size={KAI} appear />
              <Text accessibilityRole="header" style={[type.handTitle, styles.green, styles.center, styles.hand]}>
                {title}
              </Text>
              {line ? <Text style={[type.callout, styles.ink, styles.center, styles.line]}>{line}</Text> : null}
              {end.kind === 'allDone' ? (
                // Build 12 (item 96): the day's last card shows the day, big: planted and watered, never a 0.
                <DayCounts {...day} />
              ) : counts.newWords || counts.reviewed ? (
                <View testID="round-counts" style={styles.counts}>
                  {counts.newWords ? (
                    <View testID="round-planted" style={styles.count}>
                      <PlantStage stage={0} size={ICON} hidden bare testID="round-seed" />
                      <Text style={[type.title, styles.green]}>{counts.newWords}</Text>
                      <Text style={[type.body, styles.ink]}>{planted}</Text>
                    </View>
                  ) : null}
                  {counts.reviewed ? (
                    <View testID="round-watered" style={styles.count}>
                      <Drop />
                      <Text style={[type.title, styles.green]}>{counts.reviewed}</Text>
                      <Text style={[type.body, styles.ink]}>{watered}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
              {/* Extra rounds always have words (Hamid, 2026-12-09), so the day's last card is rare: Kai's line about
                  the seeds also shows on a round card whose round planted words. */}
              {end.kind !== 'allDone' && counts.newWords ? (
                <Text testID="round-seeds-line" style={[type.callout, styles.ink, styles.center, styles.line]}>
                  {t('review.roundCard.seedsLine')}
                </Text>
              ) : null}
            </>
          )}
        </Pressable>
        <WashiTape testID="round-tape" style={styles.tape} />
      </Animated.View>
    </GestureDetector>
  );
}

// Kai on the round card (Figma RC, RC4a, RC4b): happy after a round, holding a word card while the next words are
// made ("come back soon"), asleep when the day is done.
export function roundKai(end: RoundEnd, canGo: boolean): KaiState {
  if (end.big) return 'streak';
  if (canGo) return 'celebrate';
  return end.kind === 'allDone' ? 'sleeping' : end.kind === 'soon' ? 'reviewing' : 'idle';
}

// The water drop of "N watered" (Figma RC).
function Drop() {
  return (
    <View testID="round-drop" {...HIDDEN}>
      <Svg width={ICON} height={ICON} viewBox="0 0 24 24">
        <Path d="M12 2.5C9 7 5.5 10.8 5.5 15a6.5 6.5 0 0 0 13 0c0-4.2-3.5-8-6.5-12.5Z" fill={sky.drop} />
        <Path d="M9.2 14.2c-.4 1.6.3 3.2 1.6 3.9" stroke={colors.white} strokeWidth={1.6} strokeLinecap="round" fill="none" />
      </Svg>
    </View>
  );
}

// The week's days, Monday first, in the app's language ("M T W T F S S" in English).
function weekLetters(): string[] {
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat(getLanguage(), { weekday: 'narrow' });
  } catch {
    format = new Intl.DateTimeFormat('en', { weekday: 'narrow' });
  }
  // 2024-01-01 was a Monday. Noon, so no time zone moves it to another day.
  return Array.from({ length: 7 }, (_, i) => format.format(new Date(2024, 0, 1 + i, 12)));
}

// The streak card (Figma S1): a big flame, the number, "days in a row!" and this week. The days of the streak this week
// have a flame; today has a ring too. A streak counts days in a row, so they are the days up to today.
function StreakBody({ days }: { days: number }) {
  const t = useT();
  const today = (new Date().getDay() + 6) % 7; // Monday = 0
  const letters = weekLetters();
  return (
    <>
      <Flame size={BIG_FLAME} />
      <Text testID="streak-days" style={[type.display, styles.streak]}>
        {days}
      </Text>
      <Text accessibilityRole="header" style={[type.handTitle, styles.green, styles.center, styles.hand]}>
        {t('review.roundCard.daysInARow', { count: days })}
      </Text>
      <View style={styles.week} {...HIDDEN}>
        {letters.map((letter, i) => {
          const on = i <= today && i > today - days;
          return (
            <View key={i} testID={on ? `week-day-on-${i}` : `week-day-${i}`} style={styles.day}>
              <View style={[styles.dot, on && styles.dotOn, i === today && styles.dotToday]}>{on ? <Flame size={16} /> : null}</View>
              <Text style={[type.label, styles.muted]}>{letter}</Text>
            </View>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.card, backgroundColor: colors.surface, ...lift, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  inner: { flex: 1, padding: space[24], alignItems: 'center', justifyContent: 'center', gap: space[12] },
  // Figma RC: the tape's middle is 11 points below the card's top, centered, turned 4°. Not part of the tap target.
  tape: { position: 'absolute', top: TAPE_MIDDLE - TAPE.height / 2, alignSelf: 'center', transform: [{ rotate: '4deg' }] },
  center: { textAlign: 'center' },
  hand: { paddingHorizontal: space[8] }, // Caveat leans right: its last letter needs the room
  line: { maxWidth: 280 },
  counts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: space[24], rowGap: space[8], marginTop: space[8] },
  count: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  streak: { color: colors.streak },
  week: { flexDirection: 'row', gap: space[8], marginTop: space[8] },
  day: { alignItems: 'center', gap: space[4] },
  dot: { width: DOT, height: DOT, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chip },
  dotOn: { backgroundColor: terra.soft },
  dotToday: { borderWidth: 2, borderColor: colors.streak },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
});
