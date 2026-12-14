import { deckGrowth, growthOf, planGrowth } from '@/review/growth';
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import type { Plan, PlanDeck } from '@/api/client';
import { Text } from '@/components/app-text';
import { Garden, gardenCounts, grouped, roundedGoal } from '@/components/garden';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { shownTitle } from '@/i18n/app-language';
import { Kai, kaiSidePad, kaiSizeFor } from '@/kai/kai';
import { colors, decksLook, goalType, layout, radius, sheetShadow, space, type } from '@/theme/theme';

// V3 (Figma "Deck row"): a deck is a card. Its height, with the gap under it, is one step of the Edit list's drag.
export const DECK_ROW_HEIGHT = decksLook.rowPicture + 2 * space[12];
export const DECK_ROW_STEP = DECK_ROW_HEIGHT + decksLook.rowGap;
// Figma D1d (2026-12-14): Kai on the band is 83 pt high (he was about 89), 6 pt under the status bar, his figure 24 pt
// from the right edge. He stands beside the texts and adds no height, so the band is as tall as its texts.
const BAND_KAI = 83;
const BAND_KAI_TOP = 6;
const BAND_KAI_WIDTH = Math.ceil((BAND_KAI * 240) / 260); // the figure, without the empty sides of his box
// V2 round 5, part E: a deck picture in a thin round frame (the deck page, a deck made in the Kai chat).
const FRAME_ROW = 70;
const FRAME_PAD = space[4];

const share = (part: number, whole: number) => (whole > 0 ? Math.max(0, Math.min(1, part / whole)) : 0);

type BandPlan = Pick<Plan, 'goalWords' | 'learnedWords'> & { plantedWords?: number; decks?: (Pick<PlanDeck, 'stages'> & { growth?: number[] })[] };

function PlanBar({ plan, testID = 'plan-bar', style }: { plan: BandPlan; testID?: string; style?: object }) {
  return (
    <View testID={testID} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: plan.goalWords, now: plan.learnedWords }} style={[styles.bar, style]}>
      <View testID={`${testID}-fill`} style={[styles.barFill, { width: `${Math.round(share(plan.learnedWords, plan.goalWords) * 100)}%` }]} />
    </View>
  );
}

// The plan band on top of My plan (Figma D1d "plan band", Hamid 2026-12-14): "YOUR PLAN", the title "Your next 500
// words" in the hand font (the plan's size, `goalWords`, rounded to the nearest hundred, never under 100: Hamid,
// 2026-12-14, "I said rounded to 500"; `roundedGoal`), a small Kai, the bar, "12 planted · 499 to go" (exact), and
// the garden: how many words of the plan sit at each plant stage.
// The personal goal sentence the server writes (`plan.sentence`) is not shown any more: it was cut with "…", formal,
// and wrong for low levels. The title has no line limit: in a long language it takes a second line, it is never cut.
// `topInset` = the status bar, when the band is the top of a screen.
export function PlanBand({ plan, topInset = 0 }: { plan: BandPlan; topInset?: number }) {
  const t = useT();
  return (
    <View style={[styles.band, { paddingTop: topInset + space[16] }]}>
      <View testID="plan-band-top" style={styles.bandTexts}>
        <Text style={[type.label, styles.forest]}>{t('decks.band.plan').toUpperCase()}</Text>
        <Text testID="plan-title" accessibilityRole="header" style={[goalType, styles.ink]}>
          {t('onboarding.plan.title', { goal: roundedGoal(plan.goalWords) })}
        </Text>
      </View>
      <View style={styles.bandProgress}>
        <PlanBar plan={plan} style={styles.bandBar} />
        <Text style={[type.caption, styles.text2]}>{bandCount(t, plan)}</Text>
      </View>
      {plan.decks ? (
        <View style={styles.garden}>
          <Garden counts={gardenCounts(plan.decks.map(growthOf))} />
        </View>
      ) : null}
      <View testID="plan-band-kai" pointerEvents="none" style={[styles.bandKai, { top: topInset + BAND_KAI_TOP }]}>
        <Kai size={kaiSizeFor(BAND_KAI)} />
      </View>
    </View>
  );
}

// The small bar the band shrinks to when the list scrolls (Figma D1c): "Your plan", the bar, the count, a small Kai.
function PlanSmall({ plan, topInset }: { plan: BandPlan; topInset: number }) {
  const t = useT();
  return (
    <View testID="plan-small" style={[styles.small, { paddingTop: topInset + space[12] }]}>
      <View style={styles.smallTexts}>
        <Text accessibilityRole="header" style={[type.heading, styles.ink]}>
          {t('decks.band.plan')}
        </Text>
        <PlanBar plan={plan} testID="plan-small-bar" />
        <Text style={[type.caption, styles.text2]}>{bandCount(t, plan)}</Text>
      </View>
      <View pointerEvents="none">
        <Kai size={decksLook.kaiSmall} />
      </View>
    </View>
  );
}

// The row over the list: "40 decks" and Edit (Figma D1 "decks + edit"), or in Edit mode the how-to line and Done (D2).
export function PlanStrip({ label, action, onAction, editing = false }: { label: string; action?: string; onAction?: () => void; editing?: boolean }) {
  return (
    <View style={styles.strip}>
      <Text style={[editing ? type.label : type.headlineSmall, editing ? styles.muted : styles.ink, styles.stripLabel]} numberOfLines={1}>
        {label}
      </Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onAction} hitSlop={space[12]} style={styles.stripAction}>
          <Text style={editing ? [type.headlineSmall, styles.forest] : [type.smallStrong, styles.muted]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// "Add your own deck" (Figma D1): full width, green, opens the Kai chat with a new deck started.
function AddDeckButton({ onPress }: { onPress(): void }) {
  const t = useT();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('decks.addDeck')} onPress={onPress} style={({ pressed }) => [styles.add, pressed && styles.addPressed]}>
      <Icon name="plus" size={16} color={colors.surface} />
      <Text style={[type.calloutMedium, styles.onGreen]}>{t('decks.addDeck')}</Text>
    </Pressable>
  );
}

// "12 planted · 8 to go". Nothing to go (Hamid, 2026-12-14: a finished deck said "13 planted · 0 to go"): "13 planted · done".
function growthLine(t: ReturnType<typeof useT>, growth: { planted: number; toGo: number }, key: 'decks.band.growth' | 'decks.row.growth') {
  if (growth.toGo <= 0 && growth.planted > 0) return t('decks.row.done', { count: growth.planted, planted: grouped(growth.planted) });
  return t(key, { planted: grouped(growth.planted), toGo: grouped(growth.toGo) });
}

// The line under the plan's bar (SRS and growth, 2026-12-09): "12 planted · 488 to go". An older server gives no
// planted count: "12 of 500 words", as before.
function bandCount(t: ReturnType<typeof useT>, plan: BandPlan) {
  const growth = planGrowth(plan);
  return growth ? growthLine(t, growth, 'decks.band.growth') : t('decks.band.count', { learned: grouped(plan.learnedWords), goal: grouped(plan.goalWords) });
}

// "12 planted · 8 to go", "13 planted · done", "20 words · all new", "12 words · your own words" (an older server:
// "20 words · 12 learning").
export function useDeckLine() {
  const t = useT();
  return (deck: PlanDeck) => {
    const words = t('common.words', { count: deck.wordCount });
    if (deck.kind === 'random') return t('decks.row.own', { words });
    const growth = deckGrowth(deck);
    if (growth) return growth.planted > 0 ? growthLine(t, growth, 'decks.row.growth') : t('decks.row.allNew', { words });
    const learning = deck.stages.filter((stage) => stage > 0).length;
    return learning > 0 ? t('decks.row.learning', { words, learning }) : t('decks.row.allNew', { words });
  };
}

// The deck's square picture. Single-word decks have our own drawing; a deck with no picture yet (a skeleton) shows
// the deck icon. In a deck row (V3, Figma "Deck row") it is a plain round-cornered square; `framed` puts it in the thin
// frame of V2 round 5 (the deck page, a deck made in the chat). `size` is the whole square or frame.
export function DeckPicture({ deck, size, inRow = true }: { deck: Pick<PlanDeck, 'kind' | 'pictureUrl'>; size?: number; inRow?: boolean }) {
  const framed = !inRow;
  const whole = size ?? (framed ? FRAME_ROW : decksLook.rowPicture);
  const side = framed ? whole - 2 * (FRAME_PAD + 1) : whole; // inside the frame's line and padding
  const box = { width: side, height: side };
  const corner = framed ? styles.pictureFramed : styles.pictureRow;
  // Batch 0 (2026-12-08): a slow or broken picture left the frame empty for ever. The deck icon waits under the
  // picture until it is there, and stays when it cannot be loaded.
  const [loaded, setLoaded] = useState<string | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  const url = deck.kind !== 'random' && deck.pictureUrl && deck.pictureUrl !== broken ? deck.pictureUrl : null;
  const icon = (testID: string) => (
    <View testID={testID} style={[styles.picture, corner, box, styles.pictureEmpty, url ? (framed ? styles.pictureUnderFramed : styles.pictureUnder) : null]}>
      <Icon name="deck" size={24} color={colors.subtle} />
    </View>
  );
  const picture =
    deck.kind === 'random' ? (
      // V3 (2026-12-09): a cup, a book, a leaf and a key on the paper, drawn in the deck-picture style (Figma D1, D2).
      <Image testID="deck-picture-random" source={require('../../assets/decks/random-words.png')} style={[styles.picture, corner, box]} contentFit="cover" />
    ) : url ? (
      <>
        {loaded !== url ? icon('deck-picture-loading') : null}
        <Image testID="deck-picture" source={{ uri: url }} style={[styles.picture, corner, box]} contentFit="cover" transition={150} cachePolicy="memory-disk" recyclingKey={url} onLoad={() => setLoaded(url)} onError={() => setBroken(url)} />
      </>
    ) : (
      icon('deck-picture-empty')
    );
  return (
    <View testID="deck-picture-frame" style={[framed ? styles.frame : styles.rowPicture, { width: whole, height: whole }]}>
      {picture}
    </View>
  );
}

// The pictures a plan's rows show (the random deck has its own drawing in the app), each once. The Decks tab loads
// them ahead, so a row never waits for its picture.
export function picturesOf(decks: Pick<PlanDeck, 'kind' | 'pictureUrl'>[]): string[] {
  return [...new Set(decks.flatMap((d) => (d.kind !== 'random' && d.pictureUrl ? [d.pictureUrl] : [])))];
}
export function preloadDeckPictures(decks: Pick<PlanDeck, 'kind' | 'pictureUrl'>[]) {
  const urls = picturesOf(decks);
  if (!urls.length) return;
  // Only a help: a preload that fails or throws never keeps the plan from showing.
  try {
    void Promise.resolve(Image.prefetch(urls, 'memory-disk')).catch(() => false);
  } catch {}
}

// The name, the line under it and, only for a deck the learner started (a word met), a bar: the share of its words met.
export function DeckTexts({ deck }: { deck: PlanDeck }) {
  const line = useDeckLine();
  const met = deckGrowth(deck)?.planted ?? deck.stages.filter((stage) => stage > 0).length;
  return (
    <View style={styles.texts}>
      <LangText style={[type.headlineSmall, styles.ink]} numberOfLines={1}>
        {shownTitle(deck)}
      </LangText>
      <Text style={[type.caption, styles.text2]} numberOfLines={1}>
        {line(deck)}
      </Text>
      {met > 0 ? (
        <View testID="deck-progress" style={styles.rowBar}>
          <View testID="deck-progress-fill" style={[styles.rowBarFill, { width: `${Math.round(share(met, deck.stages.length || deck.wordCount) * 100)}%` }]} />
        </View>
      ) : null}
    </View>
  );
}

// One deck of the plan (Figma "Deck row"): a card. `trailing` replaces the arrow (the drag handle in edit mode).
export function DeckRow({ deck, onPress, trailing }: { deck: PlanDeck; onPress?: () => void; trailing?: ReactNode }) {
  const t = useT();
  const line = useDeckLine();
  const body = (
    <>
      <DeckPicture deck={deck} />
      <DeckTexts deck={deck} />
    </>
  );
  if (!onPress)
    return (
      <View accessible={!trailing} accessibilityLabel={`${shownTitle(deck)}, ${line(deck)}`} style={styles.row}>
        {body}
        {trailing}
      </View>
    );
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('deck.card.openNamed', { title: shownTitle(deck) })} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      {body}
      <Icon name="next" size={16} color={colors.muted} />
    </Pressable>
  );
}

type Props = {
  plan: Plan;
  topInset?: number; // the status bar, when the band is the top of the screen
  bottomSpace?: number; // room under the last row (a floating tab bar, a button)
  onOpenDeck?: (deck: PlanDeck) => void; // left out: the rows open nothing (the onboarding pop-up)
  onEdit?: () => void; // left out: no Edit
  onNewDeck?: () => void; // left out: no "Add your own deck" (the onboarding pop-up)
  shrink?: boolean; // the Decks tab: the band shrinks to the small bar on scroll (Figma D1c)
};

// The learner's plan as a picture of data (Figma D1): band, "Add your own deck", "N decks · Edit", rows. It knows
// nothing about navigation or the server: the Decks tab and the onboarding pop-up both give it a `Plan`.
export function PlanView({ plan, topInset = 0, bottomSpace = 0, onOpenDeck, onEdit, onNewDeck, shrink = false }: Props) {
  const t = useT();
  const [y] = useState(() => new Animated.Value(0));
  // The small bar fades in over the band as it leaves; while it is not there, screen readers and taps skip it.
  const [small, setSmall] = useState(false);
  // Made once: the scroll moves `y` on the UI thread; the listener only flips `small` (React skips an equal value).
  const [onScroll] = useState(() =>
    Animated.event([{ nativeEvent: { contentOffset: { y } } }], {
      useNativeDriver: true,
      listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => setSmall(e.nativeEvent.contentOffset.y > decksLook.shrinkAt + decksLook.shrinkOver / 2),
    }),
  );
  const opacity = y.interpolate({ inputRange: [decksLook.shrinkAt, decksLook.shrinkAt + decksLook.shrinkOver], outputRange: [0, 1], extrapolate: 'clamp' });
  const lift = y.interpolate({ inputRange: [decksLook.shrinkAt, decksLook.shrinkAt + decksLook.shrinkOver], outputRange: [-space[16], 0], extrapolate: 'clamp' });
  return (
    <View style={styles.root}>
      <Animated.ScrollView
        testID="plan-rows"
        style={styles.list}
        contentContainerStyle={{ paddingBottom: bottomSpace }}
        scrollEventThrottle={16}
        onScroll={shrink ? onScroll : undefined}
      >
        <PlanBand plan={plan} topInset={topInset} />
        <View style={styles.head}>
          {onNewDeck ? <AddDeckButton onPress={onNewDeck} /> : null}
          <PlanStrip label={t('decks.count', { count: plan.decks.length })} action={onEdit ? t('decks.strip.edit') : undefined} onAction={onEdit} />
        </View>
        <View style={styles.rows}>
          {plan.decks.map((deck) => (
            <DeckRow key={deck.id} deck={deck} onPress={onOpenDeck ? () => onOpenDeck(deck) : undefined} />
          ))}
        </View>
      </Animated.ScrollView>
      {shrink ? (
        <Animated.View
          pointerEvents={small ? 'auto' : 'none'}
          accessibilityElementsHidden={!small}
          importantForAccessibility={small ? 'auto' : 'no-hide-descendants'}
          style={[styles.smallWrap, { opacity, transform: [{ translateY: lift }] }]}
        >
          <PlanSmall plan={plan} topInset={topInset} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  list: { flex: 1 },
  ink: { color: colors.text },
  text2: { color: colors.text2 },
  muted: { color: colors.muted },
  forest: { color: colors.button },
  onGreen: { color: colors.surface },
  band: { backgroundColor: colors.greenBg, paddingHorizontal: decksLook.bandSide, paddingBottom: space[16] + 4, borderBottomLeftRadius: decksLook.bandRadius, borderBottomRightRadius: decksLook.bandRadius, overflow: 'hidden' },
  // The texts keep clear of Kai's figure on the right.
  bandTexts: { gap: space[4] + 2, paddingRight: BAND_KAI_WIDTH + space[8] },
  bandKai: { position: 'absolute', right: decksLook.bandSide - kaiSidePad(BAND_KAI) },
  bandProgress: { gap: space[8], marginTop: space[12] },
  bandBar: { width: decksLook.rowBarWidth + 2 },
  bar: { height: decksLook.bar, borderRadius: decksLook.bar / 2, backgroundColor: colors.chip, overflow: 'hidden' },
  barFill: { height: decksLook.bar, borderRadius: decksLook.bar / 2, backgroundColor: colors.button },
  garden: { marginTop: space[16], backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: decksLook.gardenRadius, paddingHorizontal: space[12] + 2, paddingVertical: space[12] },
  small: { flexDirection: 'row', alignItems: 'center', gap: space[16], backgroundColor: colors.greenBg, paddingHorizontal: decksLook.bandSide, paddingBottom: space[12], borderBottomLeftRadius: decksLook.smallRadius, borderBottomRightRadius: decksLook.smallRadius, ...sheetShadow },
  smallTexts: { flex: 1, gap: space[4] },
  smallWrap: { position: 'absolute', top: 0, left: 0, right: 0 },
  head: { paddingHorizontal: decksLook.listSide, paddingTop: space[16], gap: space[16] },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: layout.minTapTarget - 3, borderRadius: decksLook.addRadius, backgroundColor: colors.button },
  addPressed: { backgroundColor: colors.buttonPressed },
  strip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[12], minHeight: 24 },
  stripLabel: { flexShrink: 1 },
  stripAction: { minHeight: 24, justifyContent: 'center' },
  rows: { paddingHorizontal: decksLook.listSide, paddingTop: space[12], gap: decksLook.rowGap },
  row: { height: DECK_ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: space[12] + 2, paddingLeft: space[12], paddingRight: space[12] + 2, backgroundColor: colors.surface, borderRadius: decksLook.rowRadius, ...sheetShadow },
  rowPressed: { backgroundColor: colors.canvas },
  rowPicture: { borderRadius: decksLook.rowPictureRadius },
  frame: { padding: FRAME_PAD, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sheet, backgroundColor: colors.surface },
  picture: { overflow: 'hidden', backgroundColor: colors.greenBg },
  pictureRow: { borderRadius: decksLook.rowPictureRadius },
  pictureFramed: { borderRadius: radius.control },
  pictureEmpty: { alignItems: 'center', justifyContent: 'center' },
  pictureUnder: { position: 'absolute', top: 0, left: 0 }, // under the picture that loads, in the same place
  pictureUnderFramed: { position: 'absolute', top: FRAME_PAD, left: FRAME_PAD },
  texts: { flex: 1, gap: 3 },
  rowBar: { width: '100%', maxWidth: decksLook.rowBarWidth, height: decksLook.rowBar, borderRadius: decksLook.rowBar / 2, backgroundColor: colors.chip, overflow: 'hidden' },
  rowBarFill: { height: decksLook.rowBar, borderRadius: decksLook.rowBar / 2, backgroundColor: colors.button },
});
