import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { type SharedValue } from 'react-native-reanimated';

import type { Direction } from '@/api/client';
import { Text } from '@/components/app-text';
import { directionStyle } from '@/components/chat/direction';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { Stamp, type CardRole } from '@/review/flashcard';
import type { QuickCheck } from '@/review/types';
import { useSwipe } from '@/review/use-swipe';
import { fontFor } from '@/theme/script-font';
import { colors, layout, lift, radius, space, type } from '@/theme/theme';

const UNREAD = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', 'aria-hidden': true } as const;
const HEAD_SHARE = '47%'; // the colored top part (Figma PR1)
const OPTION_HEIGHT = 56;
const BLANK = /_{3,}/;

type Props = {
  check: QuickCheck;
  role: CardRole;
  // The option the learner tapped, or null while there is no answer.
  picked: number | null;
  // Set when the check leaves by a tap, not by a swipe: it flies off by itself.
  sentOff?: Direction | null;
  lead: SharedValue<number>;
  onPick(choice: number): void;
  onSkip(): void; // any swipe before an answer
  onGoOn(): void; // a tap or a swipe after an answer
};

// A quick check (Figma PR1 to PR3): a test inside the round, not a word card. Fill the gap: a sentence with a blank
// and two options. Pick the meaning: the word and three options. No picture. After an answer the right option is
// green and a wrong pick is red; Kai says nothing. Any swipe before an answer skips it (the stamp says SKIP).
export const QuickCheckCard = memo(function QuickCheckCard({ check, role, picked, sentOff = null, lead, onPick, onSkip, onGoOn }: Props) {
  const t = useT();
  const top = role === 'top';
  const answered = picked !== null;
  const wrong = answered && picked !== check.answer;
  const { pan, cardStyle, labelStyles, flyFromButton } = useSwipe({ enabled: top, lead, onSwipe: () => (answered ? onGoOn() : onSkip()) });
  useEffect(() => {
    if (role === 'leaving' && sentOff) flyFromButton(sentOff);
  }, [role, sentOff, flyFromButton]);

  // Once there is an answer, the blank shows the right words.
  const right = check.options[check.answer] ?? '';
  const sentence = answered ? check.prompt.replace(BLANK, right) : check.prompt;

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.card, cardStyle]} pointerEvents={top ? 'auto' : 'none'} {...(top ? null : UNREAD)}>
        <View style={styles.inner}>
          <Pressable testID={top ? 'quick-check' : undefined} accessible={false} disabled={!answered} onPress={onGoOn} style={styles.clip}>
            <View style={[styles.head, wrong && styles.headWrong]}>
              <View style={styles.tags}>
                <View style={styles.tag}>
                  <Text style={[type.labelTag, styles.white]}>{t('review.check.tag')}</Text>
                </View>
                <Text style={[type.labelTag, styles.green]}>{t(check.type === 'gap' ? 'review.check.gap' : 'review.check.meaning')}</Text>
              </View>
              <View style={styles.grow} />
              {check.type === 'meaning' && check.word ? (
                <>
                  <LangText style={[type.wordXL, styles.ink, directionStyle(check.word)]}>{check.word}</LangText>
                  {/* Figma PR2: "What does it mean?" under the word. The server sends the word itself as the prompt of
                      this check (never show the word twice): then the app asks in its own words. */}
                  {check.prompt !== check.word ? (
                    <LangText style={[type.callout, styles.text2, directionStyle(check.prompt)]}>{check.prompt}</LangText>
                  ) : (
                    <Text style={[type.callout, styles.text2, styles.question]}>{t('review.check.meaningQuestion')}</Text>
                  )}
                </>
              ) : (
                <LangText style={[type.title, styles.ink, directionStyle(sentence)]}>{sentence}</LangText>
              )}
            </View>
            <View style={styles.options}>
              {check.options.map((option, i) => {
                const isRight = answered && i === check.answer;
                const isWrong = wrong && i === picked;
                return (
                  <Pressable
                    key={i}
                    testID={`check-option-${i}`}
                    accessibilityRole="button"
                    accessibilityLabel={option}
                    accessibilityState={{ selected: picked === i, disabled: answered }}
                    disabled={answered}
                    onPress={() => onPick(i)}
                    style={({ pressed }) => [styles.option, pressed && styles.optionPressed, isRight && styles.optionRight, isWrong && styles.optionWrong]}
                  >
                    <Text numberOfLines={2} style={[type.bodyStrong, styles.optionText, fontFor(option, type.bodyStrong), directionStyle(option), answered && styles.muted, isRight && styles.green, isWrong && styles.red]}>
                      {option}
                    </Text>
                    {isRight ? (
                      <View testID={`check-right-${i}`}>
                        <Icon name="check" color={colors.greenText} />
                      </View>
                    ) : isWrong ? (
                      <View testID={`check-wrong-${i}`}>
                        <Icon name="close" color={colors.hard} />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
          {/* One stamp for every direction. Not on a check that has its answer: a swipe then only goes on. */}
          {role === 'under' || answered ? null : (
            <View style={styles.stamps} pointerEvents="none" {...UNREAD}>
              <Stamp testID="stamp-skip" style={labelStyles.any} title={t('review.stamp.skip')} note={t('review.stamp.skipNote')} color={colors.text2} />
            </View>
          )}
        </View>
      </Animated.View>
    </GestureDetector>
  );
});

const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

const styles = StyleSheet.create({
  // Like the word card: the finger is taken from the whole width of the screen.
  card: { ...FILL, left: -layout.sideMargin, right: -layout.sideMargin },
  inner: { ...FILL, left: layout.sideMargin, right: layout.sideMargin, borderRadius: radius.card, backgroundColor: colors.surface, ...lift, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  clip: { flex: 1, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  head: { height: HEAD_SHARE, padding: space[24] - space[4], paddingBottom: space[24], gap: space[8], backgroundColor: colors.greenBg },
  headWrong: { backgroundColor: colors.chip },
  tags: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  tag: { height: space[24], justifyContent: 'center', paddingHorizontal: space[8] + 2, borderRadius: radius.pill, backgroundColor: colors.button },
  grow: { flex: 1 },
  question: { textAlign: 'left' }, // under the word, on the word's side

  options: { padding: space[16], gap: space[12] },
  option: { minHeight: OPTION_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: space[12], paddingHorizontal: space[16], paddingVertical: space[12], borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  optionPressed: { backgroundColor: colors.chip },
  optionRight: { borderWidth: 2, borderColor: colors.button, backgroundColor: colors.greenBg },
  optionWrong: { borderWidth: 2, borderColor: colors.hard, backgroundColor: colors.hardTint },
  optionText: { flex: 1, color: colors.text },
  stamps: { ...FILL },
  ink: { color: colors.text },
  text2: { color: colors.text2 },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
  red: { color: colors.hard },
  white: { color: colors.white },
});
