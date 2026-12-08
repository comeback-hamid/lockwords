import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue } from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { useT } from '@/i18n';
import { Kai } from '@/kai/kai';
import type { RoundEnd } from '@/review/round-store';
import { useSwipe } from '@/review/use-swipe';
import { card as cardTokens, colors, lift, radius, space, type } from '@/theme/theme';

const KAI = 168;
const KAI_BIG = 136; // the big streak number needs the room

// The round card (Figma RC1 to RC4b; docs/v2/round-4.md, A2): the last card of every round, the size and place of a
// word card, with Kai. What this round did (new words, words reviewed, practice right), the streak line from 2 days,
// and "Swipe to continue": a swipe in any direction, or a tap, goes on (`onGoOn`). No Undo here. With nothing more today
// (`kind` 'soon' or 'allDone') it says so and cannot be swiped.
// The confetti (and a big celebration's buzz) is the round screen's: it covers the whole screen.
// The round that used up today's new words (`practiceLine`) says "Done for today ✅" and has a button to stop
// (`onDone`, to Decks); a swipe still goes on to practice (UX review 2026-12-07, #9).
export function RoundCard({ end, onGoOn, onDone }: { end: RoundEnd; onGoOn(): void; onDone?: () => void }) {
  const t = useT();
  const lead = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canGo = end.kind === 'more';
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const { pan, cardStyle } = useSwipe({ enabled: canGo, lead, onSwipe: () => (timer.current = setTimeout(onGoOn, cardTokens.flyMs)) });
  const { counts } = end;
  const doneToday = canGo && end.practiceLine;
  const title = doneToday ? t('review.roundCard.doneToday') : t('review.roundCard.title');
  const line = end.kind === 'soon' ? t('review.roundCard.soon') : end.kind === 'allDone' ? t('review.roundCard.allDone') : end.practiceLine ? t('review.roundCard.practiceNow') : null;
  const rows: { n: string; label: string }[] = [
    { n: String(counts.newWords), label: t('review.roundCard.newWords', { count: counts.newWords }) },
    { n: String(counts.reviewed), label: t('review.roundCard.reviewed', { count: counts.reviewed }) },
  ];
  if (counts.practiceTotal) rows.push({ n: t('review.roundCard.ofTotal', { right: counts.practiceRight, total: counts.practiceTotal }), label: t('review.roundCard.practiceRight') });
  // A screen reader reads the whole card as one line, and the tap is its button.
  const spoken = [end.bigStreak ? t('review.roundCard.streak', { count: end.streakDays ?? 0 }) : title, ...rows.map((r) => `${r.n} ${r.label}`), end.streakDays && !end.bigStreak ? t('review.roundCard.streak', { count: end.streakDays }) : null, line]
    .filter(Boolean)
    .join('. ');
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
          <Kai state={end.big ? 'streak' : canGo ? 'celebrate' : 'idle'} size={end.bigStreak ? KAI_BIG : KAI} />
          {end.bigStreak ? (
            <>
              <Text style={[type.display, styles.green]}>{end.streakDays}</Text>
              <Text style={[type.headline, styles.ink]}>{t('review.roundCard.daysInARow')}</Text>
            </>
          ) : (
            <Text accessibilityRole="header" style={[type.headline, styles.ink]}>
              {title}
            </Text>
          )}
          <View style={styles.rows}>
            {rows.map((r) => (
              <View key={r.label} style={styles.row}>
                <Text style={[type.title, styles.green]}>{r.n}</Text>
                <Text style={[type.body, styles.ink]}>{r.label}</Text>
              </View>
            ))}
          </View>
          {end.streakDays && !end.bigStreak ? <Text style={[type.calloutMedium, styles.ink]}>{t('review.roundCard.streak', { count: end.streakDays })}</Text> : null}
          {line ? <Text style={[type.callout, styles.muted, styles.line]}>{line}</Text> : null}
          {doneToday && onDone ? (
            <View style={styles.done}>
              <ButtonPrimary label={t('review.roundCard.doneButton')} onPress={onDone} />
            </View>
          ) : null}
          {canGo ? <Text style={[type.label, styles.muted, styles.hint]}>{t(doneToday ? 'review.roundCard.swipeMore' : 'review.roundCard.swipe')}</Text> : null}
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.card, backgroundColor: colors.surface, ...lift, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  inner: { flex: 1, padding: space[24], paddingBottom: space[48], alignItems: 'center', justifyContent: 'center', gap: space[8] },
  rows: { gap: space[4], marginVertical: space[8], alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: space[12] },
  line: { textAlign: 'center', maxWidth: 260 },
  done: { alignSelf: 'stretch', marginTop: space[16] },
  hint: { position: 'absolute', bottom: space[24] },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
});
