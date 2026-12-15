import { memo, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedReaction, useSharedValue, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';

import type { Direction, ReviewCard } from '@/api/client';
import { Text } from '@/components/app-text';
import { directionStyle, headingSide } from '@/components/chat/direction';
import { Icon } from '@/components/icon';
import { useT } from '@/i18n';
import { FitText, type Steps } from '@/review/fit-text';
import { Picture, Stamp, type CardRole } from '@/review/flashcard';
import { SentenceBody, SpellBody, type SentenceState } from '@/review/practice-cards';
import { loadVoice } from '@/review/speak';
import type { QuickCheck } from '@/review/types';
import { NO_PULL, type Pull } from '@/review/swipe-tint';
import { useSwipe } from '@/review/use-swipe';
import { colors, green, layout, lift, radius, sheetShadow, space, terra, type } from '@/theme/theme';

const UNREAD = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', 'aria-hidden': true } as const;
const HEAD_SHARE = '47%'; // the colored top part (Figma PR1)
const HEAD_RATIO = 0.47;
const OPTION_HEIGHT = 56;
const HEAD_TOP = space[24] - space[4];
const SPELL_PICTURE = '30%'; // Figma V3 PR6: the picture band on top of Spell it
const HEAD_BOTTOM = space[24];
const HEAD_GAP = space[8];
// Round 3, part F: each text's size and its two smaller theme steps. A text that does not fit takes the next step, at
// most two, then more lines (src/review/fit-text.tsx). Never `numberOfLines`: a quick check is never cut.
const SENTENCE: Steps = [type.title, type.headline, type.body];
const TRANSLATION: Steps = [type.callout, type.caption, type.caption]; // always smaller than the sentence
const WORD: Steps = [type.wordXL, type.title, type.headline];
const PROMPT: Steps = [type.callout, type.caption, type.caption];
const OPTION: Steps = [type.bodyStrong, type.calloutMedium, type.captionStrong];
const MANY = 99;
const BLANK = /_{3,}/;
// The side's tint when an answered check leaves by itself: it comes fast and goes while the card flies off.
const GLOW_IN_MS = 120;
const GLOW_OUT_MS = 260;

type Props = {
  check: QuickCheck;
  // The check's word card: its word and sound for the play button (round 5, part C). With none, the check's own word
  // (or the gap's answer) is said by the phone's voice.
  card?: Pick<ReviewCard, 'word' | 'voiceUrl'>;
  role: CardRole;
  // The option the learner tapped, or null while there is no answer. Spell it and Make a sentence (V3 batch 3) have no
  // options: their answer is the check's `answer` when right, another number when wrong.
  picked: number | null;
  // Make a sentence: the sentence sent and Kai's verdict (the round screen asks the server).
  sentence?: SentenceState;
  // Set when the check leaves by a tap, not by a swipe: it flies off by itself.
  sentOff?: Direction | null;
  lead: SharedValue<number>;
  // The round screen's tint (Figma R3, R4): an answered check lights the side it leaves to, as a word card does.
  pull?: SharedValue<Pull>;
  onPick(choice: number, text?: string): void;
  onSentence?(text: string): void;
  onSkip(): void; // any swipe before an answer
  onGoOn(): void; // a tap or a swipe after an answer
};

// A quick check (Figma PR1 to PR3): a test inside the round, not a word card. Fill the gap: a sentence with a blank
// and two options. Pick the meaning: the word and three options. No picture. After an answer the right option is
// green and a wrong pick is red; Kai says nothing. Any swipe before an answer skips it (the stamp says SKIP).
// Round 5, part C (Figma PR5, PR5b): a play button says the word, as on the word card (the server's sound, the phone's
// voice as a fallback). Pick the meaning: next to the word, from the start. Fill the gap: the word is the answer, so the
// button shows only after the answer, in the right option's row. The confetti of a right answer is the round screen's.
// V3 batch 3 (docs/product.md 7.0 "Practice"): no speaker on the card or in the options (the top bar has the word's
// sound). Two more types without options: Spell it (PR6, A0–A2) and Make a sentence (PR7, B1 and up).
// Build 18 (Hamid, 2026-12-09, item 113): an answered check leaves as a swiped word card does. A right answer (a good
// sentence too) flies to the right with the GOT IT stamp and the green side; a wrong one flies to the left with HARD
// and the terra side. By itself, by a tap, or by a swipe in any direction: the way is the answer's, never the
// finger's. It is only the look: what is saved is the answer, as before. A skip stays a skip.
export const QuickCheckCard = memo(function QuickCheckCard({ check, card, role, picked, sentence: written = null, sentOff = null, lead, pull, onPick, onSentence, onSkip, onGoOn }: Props) {
  const t = useT();
  const top = role === 'top';
  const answered = picked !== null;
  const typed = check.type === 'spell' || check.type === 'sentence';
  const wrong = answered && picked !== check.answer;
  const way: Direction | null = answered ? (wrong ? 'hard' : 'got_it') : null;
  // The drag of this card (kept here: a drag before the answer is a skip and tints nothing) and the tint of a check
  // that leaves by itself. Both go to the round's tint, on the side of the answer.
  const drag = useSharedValue<Pull>(NO_PULL);
  const glow = useSharedValue(0);
  const side = useSharedValue(0); // 1 = right (Got it), -1 = left (Hard), 0 = no answer
  useEffect(() => side.set(way === 'got_it' ? 1 : way === 'hard' ? -1 : 0), [way, side]);
  useAnimatedReaction(
    () => (side.get() ? Math.max(glow.get(), drag.get().gotIt, drag.get().hard) : 0),
    (now, before) => {
      if (!pull || now === (before ?? 0)) return;
      pull.set({ gotIt: side.get() > 0 ? now : 0, hard: side.get() < 0 ? now : 0, tooEasy: 0 });
    },
  );
  const bySwipe = useRef(false);
  const left = useRef(false);
  const { pan, cardStyle, labelStyles, flyFromButton } = useSwipe({
    enabled: top,
    lead,
    pull: drag,
    leaves: way,
    onSwipe: () => {
      bySwipe.current = true;
      if (answered) onGoOn();
      else onSkip();
    },
  });
  useEffect(() => {
    const to = way ?? sentOff;
    if (role !== 'leaving' || !to || left.current) return;
    left.current = true;
    flyFromButton(to); // nothing when the finger sent it off already
    if (way && !bySwipe.current) glow.set(withSequence(withTiming(1, { duration: GLOW_IN_MS }), withTiming(0, { duration: GLOW_OUT_MS })));
  }, [role, way, sentOff, flyFromButton, glow]);
  // A card taken away in the middle of its glow (Undo) must not leave the side lit.
  useEffect(() => () => void (left.current && !bySwipe.current && pull?.set(NO_PULL)), [pull]);
  // The word's sound file is loaded when the check is drawn, so the first tap has no delay (as on the word card).
  const voiceUrl = card?.voiceUrl;
  const spellPicture = check.type === 'spell' ? ((card as (typeof card & { imageUrl?: string | null }) | undefined)?.imageUrl ?? null) : null;
  const soundWord = card?.word;
  useEffect(() => loadVoice(voiceUrl, soundWord), [voiceUrl, soundWord]); // no file yet: asked for now (2026-12-14)

  // Once there is an answer, the blank shows the right words.
  const right = check.options[check.answer] ?? '';
  const sentence = answered ? check.prompt.replace(BLANK, right) : check.prompt;
  // Figma PR1, PR1b: the blank is green, and so are the right words that fill it.
  const blank = answered ? right : (BLANK.exec(check.prompt)?.[0] ?? '');
  // A0 and A1 (Hamid, 2026-12-14): the server sends the sentence in the learner's own language, with the gap too.
  // After the answer its gap fills with `translationAnswer`. An older server or check sends none: no line.
  const gapLine = check.type === 'gap' ? check.translation : undefined;
  const filled = answered && check.translationAnswer ? check.translationAnswer : null;
  const translation = gapLine && filled ? gapLine.replace(BLANK, filled) : gapLine;
  const translationBlank = filled ?? (gapLine ? (BLANK.exec(gapLine)?.[0] ?? '') : '');
  // Sizes for part F: the card's height, the tags' height, and the content's height (it scrolls only when even the
  // smallest steps need more room than the card has).
  const [cardHeight, setCardHeight] = useState(0);
  const [tagsHeight, setTagsHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const headMin = cardHeight * HEAD_RATIO;
  // The room for the question in the colored part, before it has to grow.
  const questionRoom = cardHeight && tagsHeight ? headMin - HEAD_TOP - HEAD_BOTTOM - tagsHeight - HEAD_GAP : undefined;

  return (
    <GestureDetector gesture={pan}>
      <Animated.View testID={role === 'leaving' ? 'check-leaving' : undefined} style={[styles.card, cardStyle]} pointerEvents={top ? 'auto' : 'none'} {...(top ? null : UNREAD)}>
        <View style={styles.inner}>
          {/* No `disabled` before an answer: in a browser it would mark every option inside as disabled. A tap does nothing then. */}
          <Pressable testID={top ? 'quick-check' : undefined} accessible={false} onPress={answered ? onGoOn : undefined} style={styles.clip} onLayout={(e) => setCardHeight(e.nativeEvent.layout.height)}>
            {typed ? (
              <View style={styles.typed}>
                {/* Figma V3 PR6: Spell it shows the word's picture on top, with the tag on it. */}
                {spellPicture ? <Picture url={spellPicture} share={SPELL_PICTURE} /> : null}
                <View style={[styles.typedTag, spellPicture && styles.tagOnPicture]}>
                  <Tag type={check.type} />
                </View>
                {check.type === 'spell' ? (
                  <SpellBody word={check.prompt} voiceUrl={voiceUrl} top={top} done={answered} onDone={(text, right) => onPick(right ? check.answer : check.answer + 1, text)} />
                ) : (
                  <SentenceBody word={check.prompt} sentence={written} onSend={(text) => onSentence?.(text)} />
                )}
              </View>
            ) : (
            <ScrollView scrollEnabled={!!cardHeight && contentHeight > cardHeight + 1} bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll} onContentSizeChange={(_, h) => setContentHeight(h)}>
            <View testID="check-head" style={[styles.head, cardHeight ? { minHeight: headMin } : styles.headShare]}>
              <View style={styles.tags} onLayout={(e) => setTagsHeight(e.nativeEvent.layout.height)}>
                <Tag type={check.type} />
              </View>
              <View style={styles.question}>
              {check.type === 'meaning' && check.word ? (
                <>
                  <View style={styles.wordRow}>
                    <View style={styles.wordText}>
                      <FitText text={check.word} steps={WORD} maxLines={2} style={[styles.ink, headingSide(check.word)]} />
                    </View>
                  </View>
                  {/* Figma PR2: "What does it mean?" under the word. The server sends the word itself as the prompt of
                      this check (never show the word twice): then the app asks in its own words. */}
                  {check.prompt !== check.word ? (
                    <FitText text={check.prompt} steps={PROMPT} maxLines={3} style={[styles.text2, headingSide(check.prompt)]} />
                  ) : (
                    <Text style={[type.callout, styles.text2, styles.questionLine]}>{t('review.check.meaningQuestion')}</Text>
                  )}
                </>
              ) : (
                <>
                  <FitText key={questionRoom ? 'room' : 'none'} testID="check-sentence" text={sentence} steps={SENTENCE} maxLines={MANY} maxHeight={questionRoom} style={[styles.ink, directionStyle(sentence), styles.centered]} mark={{ text: blank, style: styles.blank, testID: 'check-blank' }} />
                  {translation ? <FitText testID="check-translation" text={translation} steps={TRANSLATION} maxLines={MANY} style={[styles.text2, directionStyle(translation), styles.centered]} mark={{ text: translationBlank, style: styles.blank }} /> : null}
                </>
              )}
              </View>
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
                    {isRight ? (
                      <View testID={`check-right-${i}`}>
                        <Icon name="check" color={colors.greenText} />
                      </View>
                    ) : isWrong ? (
                      <View testID={`check-wrong-${i}`}>
                        <Icon name="close" color={colors.hard} />
                      </View>
                    ) : null}
                    <View style={styles.optionLabel}>
                      <FitText testID={`check-option-text-${i}`} text={option} steps={OPTION} maxLines={2} style={[styles.optionText, directionStyle(option), styles.centered, answered && styles.muted, isRight && styles.green, isWrong && styles.red]} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
            </ScrollView>
            )}
          </Pressable>
          {/* One stamp for every direction. Before the answer: SKIP. After it: the answer's own stamp, as on a word
              card (no note: the word card's notes are about the swipe, not about a practice). */}
          {role === 'under' ? null : (
            <View style={styles.stamps} pointerEvents="none" {...UNREAD}>
              {way === 'got_it' ? (
                <Stamp testID="stamp-got-it" style={labelStyles.any} title={t('review.stamp.gotIt')} note={null} color={green.forest} tilt="12deg" />
              ) : way === 'hard' ? (
                <Stamp testID="stamp-hard" style={labelStyles.any} title={t('review.stamp.hard')} note={null} color={terra.terracotta} tilt="-12deg" />
              ) : (
                <Stamp testID="stamp-skip" style={labelStyles.any} title={t('review.stamp.skip')} note={t('review.stamp.skipNote')} color={colors.text2} tilt="8deg" outline />
              )}
            </View>
          )}
        </View>
      </Animated.View>
    </GestureDetector>
  );
});

// One butter pill (Figma V3 PR2b, PR6, PR7): "✧ QUICK CHECK · PICK THE MEANING", "✧ PRACTICE · HEAR IT, SPELL IT".
const TAGS = { meaning: ['review.check.tag', 'review.check.meaning'], gap: ['review.check.tag', 'review.check.gap'], spell: ['review.check.practice', 'review.check.spell'], sentence: ['review.check.practice', 'review.check.sentence'] } as const;
const DOT = ' · ';
function Tag({ type: kind }: { type: QuickCheck['type'] }) {
  const t = useT();
  const [first, second] = TAGS[kind];
  return (
    <View style={styles.tag}>
      <Icon name="sparkle" color={colors.text} />
      <Text style={[type.labelTag, styles.ink]}>{t(first)}</Text>
      <Text style={[type.labelTag, styles.ink]}>{DOT}</Text>
      <Text style={[type.labelTag, styles.ink]}>{t(second)}</Text>
    </View>
  );
}

const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

const styles = StyleSheet.create({
  // Like the word card: the finger is taken from the whole width of the screen.
  card: { ...FILL, left: -layout.sideMargin, right: -layout.sideMargin },
  inner: { ...FILL, left: layout.sideMargin, right: layout.sideMargin, borderRadius: radius.card, backgroundColor: colors.surface, ...lift, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  clip: { flex: 1, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  scroll: { flexGrow: 1 },
  head: { paddingTop: HEAD_TOP, paddingHorizontal: HEAD_TOP, paddingBottom: HEAD_BOTTOM, gap: HEAD_GAP, backgroundColor: colors.greenBg },
  headShare: { height: HEAD_SHARE },
  tags: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  tag: { height: space[24] + 4, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space[4], paddingHorizontal: space[12], borderRadius: radius.pill, backgroundColor: colors.tooEasyTint },
  typed: { flex: 1 },
  typedTag: { paddingTop: HEAD_TOP, paddingHorizontal: HEAD_TOP },
  tagOnPicture: { position: 'absolute', top: 0, left: 0, paddingTop: space[12], paddingHorizontal: space[12] }, // Figma PR6: 12 from the corner
  question: { flex: 1, justifyContent: 'center', gap: HEAD_GAP },
  centered: { textAlign: 'center' }, // Figma PR1: the gap sentence and every option are centered
  blank: { color: colors.button },
  questionLine: { textAlign: 'left' }, // under the word, on the word's side
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  wordText: { flex: 1 },
  speaker: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chip },
  speakerPressed: { backgroundColor: colors.line }, // darker while the finger is on it, as on the word card

  options: { padding: space[16], gap: space[12] },
  // Figma PR1 "Quiz option": a paper pill with a soft shadow and no line; the mark sits before the words, all centered.
  option: { minHeight: OPTION_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[8], paddingHorizontal: space[16], paddingVertical: space[12], borderRadius: radius.control, backgroundColor: colors.surface, ...sheetShadow },
  optionLabel: { flexShrink: 1 },
  optionPressed: { backgroundColor: colors.chip },
  optionRight: { borderWidth: 2, borderColor: colors.button, backgroundColor: colors.greenBg },
  optionWrong: { borderWidth: 2, borderColor: colors.hard, backgroundColor: colors.hardTint },
  optionText: { color: colors.text },
  stamps: { ...FILL },
  ink: { color: colors.text },
  text2: { color: colors.text2 },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
  red: { color: colors.hard },
  white: { color: colors.white },
});
