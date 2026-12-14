import { isUnseen } from '@/review/growth';
import { Image } from 'expo-image';
import { exampleMark } from './example-mark';
import { memo, useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming, type AnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';

import type { Direction, ReviewCard } from '@/api/client';
import { Text } from '@/components/app-text';
import { directionStyle, isRtl } from '@/components/chat/direction';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { infoParts, WordInfoLine, type WordInfo } from '@/review/word-info';
import { noteWordInfoSeen } from '@/analytics/seen';
import { PlantStage } from '@/components/plant-stage';
import { useT } from '@/i18n';
import { loadVoice, sayWord, warmUpSpeech } from '@/review/speak';
import type { Pull } from '@/review/swipe-tint';
import type { Nudge } from '@/review/nudge';
import { useSwipe } from '@/review/use-swipe';
import { wordLayout, wordLineHeight } from '@/review/word-size';
import { fontFor } from '@/theme/script-font';
import { card as tokens, colors, green, ink, layout, lift, ochre, radius, space, terra, type } from '@/theme/theme';
import { byPlace } from '@/widgets/how-to';

// Where a card is in the stack. `top` is the one the learner reads and moves. `under` is the next card, already
// drawn so it is there the moment the top one leaves. `leaving` is on its way off the screen.
export type CardRole = 'top' | 'under' | 'leaving';

// Not read by a screen reader (and not found by a test or a Maestro flow as "visible").
const UNREAD = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', 'aria-hidden': true } as const;
const unread = (hide: boolean) => (hide ? UNREAD : null);

const KAI_FACE = require('../../assets/tabs/kai-on.png');
const UNDER_SCALE = 0.96;
const WORD_ROW_TOP = space[4];
const FRONT_WORD_TOP = space[16];
const BACK_BODY_TOP = space[24] - space[4];
const PERSPECTIVE = 1200;

type Props = {
  card: ReviewCard;
  role: CardRole;
  flipped: boolean;
  // Set when the card leaves by a button, not by a swipe: it flies off by itself.
  sentOff?: Direction | null;
  lead: SharedValue<number>;
  // V3 R3–R5: how far the card is pulled toward each answer, for the round screen's tint and hints.
  pull?: SharedValue<Pull>;
  onFlip(): void;
  canSwipe?: boolean; // false = a look card (the word tapped on the widget, not due today)
  onSwipe(direction: Direction): void;
  // The round Kai button on the back (V3): opens the Kai tab about this card. None = no button (the onboarding round).
  onKai?: () => void;
  // The Kai button's coach is on screen (build 18, item 117): a green ring around the button.
  kaiHint?: boolean;
  // The first-round tutorial: the one swipe that counts now. Every other swipe goes back to its place.
  only?: Direction | null;
  // The first-round tutorial: the card invites the step's move (src/review/nudge.ts). Top card only.
  nudge?: Nudge | null;
};

// The word card (Figma: Flashcard, Flashcard · back, Flashcard · rules). Picture on top, the word under it,
// the same on both sides. A tap flips it; a drag moves it, with the label of that direction growing on it.
export const Flashcard = memo(function Flashcard({ card, role, flipped, sentOff = null, lead, pull, canSwipe = true, only = null, nudge = null, onFlip, onSwipe, onKai, kaiHint = false }: Props) {
  const t = useT();
  const top = role === 'top';
  const { pan, cardStyle, labelStyles, flyFromButton, wasDrag } = useSwipe({ enabled: top, allowed: canSwipe, lead, onSwipe, only, pull, nudge: top ? nudge : null });
  // A tap, unless the finger dragged the card on its way.
  const tap = (action: () => void) => () => {
    if (!wasDrag()) action();
  };

  // Left by a button: fly off now. (A swiped card is already flying; `flyOff` does nothing then.)
  useEffect(() => {
    if (role === 'leaving' && sentOff) flyFromButton(sentOff);
  }, [role, sentOff, flyFromButton]);

  // The card under the top one is a little smaller and rises as the top one is dragged away.
  const risen = useSharedValue(role === 'under' ? 0 : 1);
  const follows = useSharedValue(role === 'under' ? 1 : 0);
  useEffect(() => {
    if (role === 'under') return;
    // Now the top card: go on from where the drag left it, in one step on the UI thread, so nothing jumps.
    scheduleOnUI(() => {
      'worklet';
      if (!follows.get()) return;
      risen.set(Math.max(risen.get(), lead.get()));
      follows.set(0);
      lead.set(0);
      risen.set(withTiming(1, { duration: 160 }));
    });
  }, [role, follows, risen, lead]);
  const riseStyle = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(Math.max(risen.get(), follows.get() * lead.get()), [0, 1], [UNDER_SCALE, 1]) }] }));

  // The flip: the whole card turns around its vertical middle; the sides swap at the half turn.
  // Analytics: the word info line was seen (once per card per app run; src/analytics/seen.ts).
  useEffect(() => {
    if (top && flipped) noteWordInfoSeen(card.id, card.info);
  }, [top, flipped, card.id, card.info]);

  const turn = useSharedValue(flipped ? 1 : 0);
  useEffect(() => {
    turn.set(withTiming(flipped ? 1 : 0, { duration: tokens.flipMs, easing: Easing.inOut(Easing.cubic) }));
  }, [flipped, turn]);
  // Each side turns by itself: the front to its edge in the first half, the back from its edge in the second.
  // A side that rests has no 3D transform at all: iOS draws a layer inside a 3D turn as a soft picture, so the back
  // (which used to rest at 180° + 180°) was blurry (found on Hamid's iPhone, 2026-11-24).
  const frontStyle = useAnimatedStyle(() => {
    const t = turn.get();
    return { opacity: t < 0.5 ? 1 : 0, transform: t <= 0 ? [{ rotateY: '0deg' }] : [{ perspective: PERSPECTIVE }, { rotateY: `${interpolate(t, [0, 0.5], [0, 90], 'clamp')}deg` }] };
  });
  const backStyle = useAnimatedStyle(() => {
    const t = turn.get();
    return { opacity: t < 0.5 ? 0 : 1, transform: t >= 1 ? [{ rotateY: '0deg' }] : [{ perspective: PERSPECTIVE }, { rotateY: `${interpolate(t, [0.5, 1], [-90, 0], 'clamp')}deg` }] };
  });
  const imageUrl = (card as ReviewCard & { imageUrl?: string | null }).imageUrl ?? null; // the picture field of the card API
  const say = tap(() => sayWord(card.word, card.voiceUrl));
  // The word's sound file (when the card has one) is loaded as soon as the card is drawn, also under the top card.
  useEffect(() => loadVoice(card.voiceUrl), [card.voiceUrl]);
  // The voice is loaded when the first card shows, so the first tap on the speaker does not start late.
  useEffect(() => {
    if (top) warmUpSpeech();
  }, [top]);

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.card, cardStyle]} pointerEvents={top ? 'auto' : 'none'} {...unread(!top)}>
        <Animated.View style={[styles.inner, riseStyle]}>
          <Pressable testID={top ? 'review-card' : undefined} accessible={false} onPress={tap(onFlip)} style={styles.fill}>
            <View style={styles.fill}>
              <Face testID="card-front" style={frontStyle} shown={!flipped}>
                <Picture url={imageUrl} share={tokens.pictureFront} stage={card.stage} />
                <View style={styles.frontBody}>
                  <View testID="card-word-box" style={[styles.frontWord, { minHeight: frontWordHeight(card.word) }]}>
                    <Word card={card} met />
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('word.say')} onPress={say} style={({ pressed }) => [styles.speaker, styles.speakerFront, pressed && styles.speakerPressed]}>
                    <Icon name="speaker" color={colors.text2} />
                  </Pressable>
                  <View style={styles.frontRest} />
                  <Text style={[type.label, styles.muted]}>{t('review.card.tapToFlip')}</Text>
                </View>
              </Face>

              <Face testID="card-back" style={backStyle} shown={flipped}>
                <CardBack card={card} imageUrl={imageUrl} onSay={say} onKai={onKai ? tap(onKai) : undefined} kaiHint={kaiHint} met />
              </Face>
            </View>
          </Pressable>

          {/* The swipe labels (Figma: Stamp). They are a picture of the drag: opacity follows the finger. */}
          {role === 'under' ? null : (
          <View style={styles.stamps} pointerEvents="none" {...UNREAD}>
            <Stamp testID="stamp-got-it" style={labelStyles.gotIt} title={t('review.stamp.gotIt')} note={t('review.stamp.gotItNote')} color={green.forest} tilt="12deg" />
            <Stamp testID="stamp-hard" style={labelStyles.hard} title={t('review.stamp.hard')} note={t(byPlace({ lock: 'review.stamp.hardNote', home: 'review.stamp.hardNoteHome', none: 'review.stamp.hardNoteWeb' }))} color={terra.terracotta} tilt="-12deg" />
            <Stamp testID="stamp-too-easy" style={labelStyles.tooEasy} title={t('review.stamp.tooEasy')} note={t('review.stamp.tooEasyNote')} color={ochre.deep} />
          </View>
          )}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
});

// What the back side shows. A review card has all of it; so has a word of a prepared deck (`GET /v1/decks/{id}`).
export type BackOfCard = Pick<ReviewCard, 'word' | 'translation' | 'example' | 'exampleTranslation' | 'stage'> & { planted?: boolean; meaning?: string; imageUrl?: string | null; voiceUrl?: string | null; info?: WordInfo | null };

// The back side of the word card (Figma R2): picture, word with its plant, sound, meaning, example, and the round Kai
// button when `onKai` is given (V3: it replaces "Make a sentence"; Kai offers it in the Kai tab). Left-aligned. One
// part for the review card and for the card on the deck page (round 2, part 4), so both have the same sizes and the
// same picture crop.
// `met`: the card is in a practice session, so the learner met the word: it shows the seed at least, never the empty
// pot (Hamid, 2026-12-14). The deck page's card leaves it out.
function CardBack({ card, imageUrl, onSay, onKai, kaiHint = false, heading = false, met = false }: { card: BackOfCard; imageUrl: string | null; onSay(): void; onKai?: () => void; kaiHint?: boolean; heading?: boolean; met?: boolean }) {
  const t = useT();
  const fit = wordLayout(card.word);
  const bare = exampleMark(card.word, card.example); // the part of the example to color
  const parts = card.example.split(bare);
  return (
    <>
      <Picture url={imageUrl} share={tokens.pictureBack} gives stage={card.stage} unseen={!met && isUnseen(card)} />
      <View style={styles.backBody}>
        <View style={styles.head}>
          <Word card={card} heading={heading} start met={met} />
          {/* Higher levels read the meaning in the language they learn (Figma O12c); others the translation. */}
          <LangText style={[type.heading, styles.text2]}>{card.meaning ?? card.translation}</LangText>
        </View>
        <View style={styles.example}>
          <Text accessibilityLabel={card.example} style={[type.body, styles.ink, fontFor(card.example, type.body), directionStyle(card.example)]}>
            {parts.map((part, i) => (
              <Text key={i}>
                {part}
                {i < parts.length - 1 ? <Text style={[type.bodyStrong, styles.green, fontFor(card.example, type.bodyStrong)]}>{bare}</Text> : null}
              </Text>
            ))}
          </Text>
          <LangText style={[type.callout, styles.muted, directionStyle(card.exampleTranslation)]}>{card.exampleTranslation}</LangText>
        </View>
        <View style={styles.grow} />
        {/* The foot of the card (Figma 6154:3822): the word info line on the left, the round Kai button on the right
            (the Kai tab opens about this card). Kept clear of the text above. No info and no button = no row. */}
        {onKai || infoParts(card.info, t).length > 0 ? (
          <View style={styles.foot}>
            <WordInfoLine info={card.info} />
            {onKai ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('review.card.askKai')} onPress={onKai} hitSlop={8} style={({ pressed }) => [styles.kai, kaiHint && styles.kaiHint, pressed && styles.kaiPressed]}>
                <View style={styles.kaiFace}>
                  <Image source={KAI_FACE} style={styles.kaiGlyph} contentFit="contain" accessibilityElementsHidden />
                </View>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {/* A fixed place beside the first line, outside the word row: a long word can never push it off the card. */}
        <Pressable accessibilityRole="button" accessibilityLabel={t('word.say')} onPress={onSay} style={({ pressed }) => [styles.speaker, styles.speakerBack, { top: BACK_BODY_TOP + WORD_ROW_TOP + (firstLineHeight(wordLineHeight(card.word, fit.size)) - tokens.speakerBack) / 2 }, pressed && styles.speakerPressed]}>
          <Icon name="speaker" color={colors.text2} />
        </Pressable>
      </View>
    </>
  );
}

// The back side alone, outside a round: the card that opens from a word on the deck page. The same part as the review
// card's back, so the same ratio and picture crop when it gets the same box. No flip, no swipe, no "Make a sentence".
export function CardBackAlone({ card }: { card: BackOfCard }) {
  const voiceUrl = card.voiceUrl;
  useEffect(() => {
    warmUpSpeech(); // so the first tap on the speaker does not start late
    return loadVoice(voiceUrl);
  }, [voiceUrl]);
  return (
    <View testID="card-back" style={styles.face}>
      <View style={styles.clip}>
        <CardBack card={card} imageUrl={card.imageUrl ?? null} heading onSay={() => sayWord(card.word, voiceUrl)} />
      </View>
    </View>
  );
}

// One side of the card. The side that is turned away cannot be read or touched.
function Face({ testID, style, shown, children }: { testID: string; style: StyleProp<AnimatedStyle<ViewStyle>>; shown: boolean; children: ReactNode }) {
  return (
    <Animated.View testID={testID} style={[styles.face, style]} pointerEvents={shown ? 'auto' : 'none'} {...unread(!shown)}>
      <View style={styles.clip}>{children}</View>
    </Animated.View>
  );
}

// The top of the card, on both sides: the word's picture, or a quiet placeholder while there is none.
// `gives` (the back): when the text under it needs more room than is left, the picture gets shorter, so the Use it
// button is never pushed off the card (a small phone, a long meaning and example).
// The placeholder is always under the picture, so a picture that is still loading shows it, never an empty box; a
// picture that cannot be loaded is taken away (batch 0, 2026-12-08). Pictures are kept on the phone's disk too
// (`cachePolicy`), and the round loads the next cards' pictures ahead (`preloadPictures`).
// Build 12, item 92 (Hamid, 2026-12-09: "no broken picture box"): a card with no picture (none was made, or it cannot
// be loaded) shows the word's own plant, big, on its cream circle: it looks meant, not broken. While a picture loads
// the place is plain paper, with no icon.
// Build 17, item 124 (photo 7: the top half of a card was empty). That card had a picture address, and the picture
// neither came nor failed, so the box stayed plain paper for good. Now the plain paper lasts `PICTURE_WAIT_MS` at
// most: then the word's plant shows under the picture, and the picture still takes its place when it comes. A word
// not planted yet (`unseen`, outside a session only) shows the empty pot, as next to the word.
const NO_PICTURE_PLANT = 104;
export const PICTURE_WAIT_MS = 3000;
export function Picture({ url, share, gives = false, stage = 0, unseen = false }: { url: string | null; share: `${number}%`; gives?: boolean; stage?: number; unseen?: boolean }) {
  const [broken, setBroken] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [late, setLate] = useState<string | null>(null);
  const shown = url && broken !== url ? url : null;
  const waiting = shown !== null && loaded !== shown;
  useEffect(() => {
    if (!waiting || !shown) return;
    const timer = setTimeout(() => setLate(shown), PICTURE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting, shown]);
  const plant = (
    <View testID="card-picture-placeholder" style={styles.placeholder}>
      <PlantStage stage={stage} unseen={unseen} size={NO_PICTURE_PLANT} hidden testID="card-picture-plant" />
    </View>
  );
  return (
    <View testID="card-picture" style={[styles.picture, url ? styles.pictureShown : null, { height: share }, gives && styles.pictureGives]}>
      {shown ? (
        <>
          {!waiting ? null : late === shown ? plant : <View testID="card-picture-loading" style={styles.placeholder} />}
          <Image testID="card-image" source={{ uri: shown }} contentFit="contain" transition={150} cachePolicy="memory-disk" recyclingKey={shown} onLoad={() => setLoaded(shown)} onError={() => setBroken(shown)} style={styles.fill} accessibilityElementsHidden />
        </>
      ) : (
        plant
      )}
    </View>
  );
}

// The pictures of the cards that come next, loaded into the cache before their card is on top.
export function preloadPictures(urls: (string | null | undefined)[]) {
  const wanted = [...new Set(urls.filter((u): u is string => !!u))];
  if (!wanted.length) return;
  try {
    void Promise.resolve(Image.prefetch(wanted, 'memory-disk')).catch(() => false);
  } catch {} // only a help: never stops the round
}

// The plant and the first line of the word share one middle: the row's first line is as tall as the taller of the two.
// (Before build 18 a small word's first line sat above the middle of its plant: photo 7 of build 17.)
const firstLineHeight = (lineHeight: number) => Math.max(lineHeight, tokens.plant);

// The front's word box takes its share of the free room (flex), but never less than the word's own lines: when it
// was shorter, iOS dropped a second line ("under the weather" showed "under the", walkthrough 2026-12-08).
function frontWordHeight(word: string): number {
  const { size, lines } = wordLayout(word);
  const lineHeight = wordLineHeight(word, size);
  return FRONT_WORD_TOP + WORD_ROW_TOP + Math.max(tokens.plant, (firstLineHeight(lineHeight) - lineHeight) / 2 + lines.length * lineHeight);
}

// The word with its plant stage (V3): centered on the front, from the start on the back (`start`). The plant sits on
// the first line, its middle on the line's middle. One or two lines, never three; a word is never cut: the font gets
// smaller instead (src/review/word-size.ts).
// Build 17, item 124 (Hamid: "The word is also not centered next to its icon"): the plant and the word are one group,
// centered in the card as one. A word on two lines begins both lines beside the plant (as on the back): with centered
// lines a short first line stood far from the plant and the pair looked off-center. A right-to-left word on two lines
// keeps centered lines (the plant is on its left; layouts are not mirrored in this version).
function Word({ card, heading = false, start = false, met = false }: { card: Pick<ReviewCard, 'word' | 'stage'> & { planted?: boolean }; heading?: boolean; start?: boolean; met?: boolean }) {
  const { size, lines } = wordLayout(card.word);
  const lineHeight = wordLineHeight(card.word, size); // taller for Persian and Arabic, so marks above are not cut
  const first = firstLineHeight(lineHeight);
  const fromStart = start || (lines.length > 1 && !isRtl(card.word));
  return (
    <View testID="card-word-row" style={[styles.wordRow, start && styles.wordRowStart]}>
      <View testID="card-word-plant" style={{ marginTop: (first - tokens.plant) / 2 }}>
        <PlantStage stage={card.stage} unseen={!met && isUnseen(card)} size={tokens.plant} testID="card-plant" />
      </View>
      <Text accessibilityRole={heading ? 'header' : undefined} accessibilityLabel={card.word} numberOfLines={lines.length} adjustsFontSizeToFit minimumFontScale={0.5} style={[type.wordXL, styles.word, fromStart && styles.wordStart, { fontSize: size, lineHeight, marginTop: (first - lineHeight) / 2 }, fontFor(card.word, type.wordXL)]}>
        {lines.join('\n')}
      </Text>
    </View>
  );
}

// The swipe stamp (V3, Figma "Swipe stamp" 6007:422): filled with its color, white text, a soft shadow, about the
// middle of the screen, tilted with the swipe (`tilt`). Its opacity follows the finger.
// `outline` (Figma V3 PR3, SKIP): paper inside, a thick line and the text in `color`, as a rubber stamp.
export function Stamp({ testID, style, title, note, color, tilt = '0deg', outline = false }: { testID: string; style: StyleProp<AnimatedStyle<ViewStyle>>; title: string; note: string | null; color: string; tilt?: `${number}deg`; outline?: boolean }) {
  const ink = outline ? { color } : styles.onColor;
  return (
    <Animated.View style={[styles.stampBox, style]}>
      <View testID={testID} style={[styles.stamp, outline ? [styles.stampOutline, { borderColor: color }] : { backgroundColor: color }, { transform: [{ rotate: tilt }] }]}>
        <Text style={[type.stamp, ink]}>{title}</Text>
        {note ? <Text style={[type.label, ink]}>{note}</Text> : null}
      </View>
    </Animated.View>
  );
}

const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

const styles = StyleSheet.create({
  fill: { ...FILL },
  // The card takes the finger from the whole width of the screen, also from the margins beside it: a swipe often
  // starts at the screen edge.
  card: { ...FILL, left: -layout.sideMargin, right: -layout.sideMargin },
  inner: { ...FILL, left: layout.sideMargin, right: layout.sideMargin },
  // The shadow sits on each side (a view that clips its content cannot also cast a shadow).
  face: { ...FILL, borderRadius: radius.card, backgroundColor: colors.surface, ...lift, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  clip: { flex: 1, borderRadius: radius.card, overflow: 'hidden' },
  picture: { backgroundColor: colors.canvas, borderBottomWidth: 1, borderBottomColor: colors.divider },
  // A picture is 3 : 2 and the box is another shape on most phones: the whole picture shows (contain), on its own
  // background, so nothing is cut and no band shows (bug of 2026-12-07).
  pictureShown: { backgroundColor: colors.pictureBackground },
  placeholder: { ...FILL, alignItems: 'center', justifyContent: 'center' },
  frontBody: { flex: 1, alignItems: 'center', paddingHorizontal: space[24] - space[4], paddingBottom: space[24] },
  frontWord: { flex: 3, justifyContent: 'flex-end', paddingTop: FRONT_WORD_TOP },
  frontRest: { flex: 2 },
  pictureGives: { flexShrink: 1, minHeight: tokens.pictureBackLeast },
  // As tall as its text needs, and it takes the room that is left: the picture gives way, the text does not.
  backBody: { flexGrow: 1, flexShrink: 0, gap: space[16], paddingHorizontal: space[24] - space[4], paddingTop: BACK_BODY_TOP, paddingBottom: space[24] },
  head: { gap: space[4] },
  example: { gap: space[8] - 2 },
  wordRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: tokens.plantGap, paddingTop: WORD_ROW_TOP },
  wordRowStart: { justifyContent: 'flex-start', paddingRight: tokens.speakerBack + space[8] },
  word: { color: colors.text, textAlign: 'center', maxWidth: tokens.wordMaxWidth },
  wordStart: { textAlign: 'left' },
  speaker: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chip },
  speakerPressed: { backgroundColor: colors.line }, // darker while the finger is on it, so a tap is felt
  speakerFront: { width: tokens.speakerFront, height: tokens.speakerFront, marginTop: space[24] - space[4] },
  speakerBack: { position: 'absolute', right: tokens.speakerInset, width: tokens.speakerBack, height: tokens.speakerBack },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  ink: { color: colors.text },
  text2: { color: colors.text2 },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
  white: { color: colors.white },
  rule: { height: 1, backgroundColor: colors.divider },
  foot: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-end', gap: space[12] },
  kai: { width: tokens.kaiButton, height: tokens.kaiButton, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: green.forest, backgroundColor: colors.surface, ...lift, shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  kaiHint: { borderWidth: 3, borderColor: colors.button }, // the coach's ring, as around Undo in the swipe lesson
  kaiPressed: { backgroundColor: colors.chip },
  kaiFace: { width: tokens.kaiFace, height: tokens.kaiFace, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: green.mint },
  kaiGlyph: { width: 30, height: 30 },
  stamps: { ...FILL },
  stampBox: { position: 'absolute', top: tokens.stampTop, left: 0, right: 0, alignItems: 'center' },
  stamp: { alignItems: 'center', gap: space[4], paddingHorizontal: space[24], paddingVertical: space[12], borderRadius: 12, ...lift, shadowColor: ink.primary, shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  stampOutline: { borderWidth: 3, backgroundColor: colors.surface },
  onColor: { color: colors.white },
});
