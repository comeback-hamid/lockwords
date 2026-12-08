import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { Plan, PlanDeck } from '@/api/client';
import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { PlantStage } from '@/components/plant-stage';
import { colors, layout, radius, space, type } from '@/theme/theme';
import { shownTitle } from '@/i18n/app-language';

export const DECK_ROW_HEIGHT = 84; // Figma D1 "Deck row · edge to edge"
// Round 5, part E (Figma D1, D3): every deck picture sits in a round-cornered frame: a thin line, a little padding.
const FRAME_ROW = DECK_ROW_HEIGHT - 14; // the frame in a row, picture and padding together
const FRAME_PAD = space[4];
const SQUARE = 8;

// "1,000": the same grouping in every phone language, as in Figma.
const count = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// The green band on top of the plan (Figma "Plan header · green band"): what the plan is, how far the learner is,
// and the one sentence the server wrote for this learner. `topInset` = the status bar, when the band is the top of a screen.
export function PlanBand({ plan, topInset = 0 }: { plan: Pick<Plan, 'goalWords' | 'learnedWords' | 'sentence'>; topInset?: number }) {
  const t = useT();
  const share = plan.goalWords > 0 ? Math.max(0, Math.min(1, plan.learnedWords / plan.goalWords)) : 0;
  return (
    <View style={[styles.band, { paddingTop: topInset + space[8] }]}>
      <View style={styles.bandTitle}>
        <Text accessibilityRole="header" style={[type.bodyStrong, styles.ink]}>
          {t('decks.band.title', { goal: count(plan.goalWords) })}
        </Text>
        <Text style={[type.label, styles.green]}>{t('decks.band.count', { learned: count(plan.learnedWords), goal: count(plan.goalWords) })}</Text>
      </View>
      <View testID="plan-bar" accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: plan.goalWords, now: plan.learnedWords }} style={styles.bar}>
        <View testID="plan-bar-fill" style={[styles.barFill, { width: `${Math.round(share * 100)}%` }]} />
      </View>
      {plan.sentence ? (
        <LangText testID="plan-sentence" style={[type.calloutMedium, styles.green]}>
          {plan.sentence}
        </LangText>
      ) : null}
    </View>
  );
}

// The gray strip between the band and the list (Figma "Strip · your decks + Edit"): a small label and one text button.
export function PlanStrip({ label, action, onAction }: { label: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.strip}>
      <Text style={[type.label, styles.muted, styles.stripLabel]} numberOfLines={1}>
        {label}
      </Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onAction} hitSlop={space[12]} style={styles.stripAction}>
          <Text style={[type.calloutMedium, styles.green]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// "20 words · 12 learning", "20 words · all new", "12 words · your own words".
export function useDeckLine() {
  const t = useT();
  return (deck: PlanDeck) => {
    const words = t('common.words', { count: deck.wordCount });
    if (deck.kind === 'random') return t('decks.row.own', { words });
    const learning = deck.stages.filter((stage) => stage > 0).length;
    return learning > 0 ? t('decks.row.learning', { words, learning }) : t('decks.row.allNew', { words });
  };
}

// The deck's square picture in its round frame (round 5, part E). Single-word decks have our own drawing; a deck with
// no picture yet (a skeleton) shows the deck icon. `size` is the whole frame; `inRow` keeps it off the row's left edge.
export function DeckPicture({ deck, size = FRAME_ROW, inRow = true }: { deck: Pick<PlanDeck, 'kind' | 'pictureUrl'>; size?: number; inRow?: boolean }) {
  const side = size - 2 * (FRAME_PAD + 1); // inside the frame's line and padding
  const box = { width: side, height: side };
  // Batch 0 (2026-12-08): a slow or broken picture left the frame empty for ever. The deck icon waits under the
  // picture until it is there, and stays when it cannot be loaded.
  const [loaded, setLoaded] = useState<string | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  const url = deck.kind !== 'random' && deck.pictureUrl && deck.pictureUrl !== broken ? deck.pictureUrl : null;
  const icon = (testID: string) => (
    <View testID={testID} style={[styles.picture, box, styles.pictureEmpty, url ? styles.pictureUnder : null]}>
      <Icon name="deck" size={24} color={colors.subtle} />
    </View>
  );
  const picture =
    deck.kind === 'random' ? (
      <Image source={require('../../assets/decks/random-words.png')} style={[styles.picture, box]} contentFit="cover" />
    ) : url ? (
      <>
        {loaded !== url ? icon('deck-picture-loading') : null}
        <Image testID="deck-picture" source={{ uri: url }} style={[styles.picture, box]} contentFit="cover" transition={150} cachePolicy="memory-disk" recyclingKey={url} onLoad={() => setLoaded(url)} onError={() => setBroken(url)} />
      </>
    ) : (
      icon('deck-picture-empty')
    );
  return (
    <View testID="deck-picture-frame" style={[styles.frame, { width: size, height: size }, inRow && styles.frameInRow]}>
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

// The name, the line under it and a row of plants (V3 plant stages): one per word, the most grown first. A word that was never
// reviewed is gray, so a deck that is not started is all gray.
export function DeckTexts({ deck }: { deck: PlanDeck }) {
  const line = useDeckLine();
  return (
    <View style={styles.texts}>
      <LangText style={[type.bodyStrong, styles.ink]} numberOfLines={1}>
        {shownTitle(deck)}
      </LangText>
      <Text style={[type.caption, styles.muted, styles.line]} numberOfLines={1}>
        {line(deck)}
      </Text>
      <View style={styles.chain}>
        {[...deck.stages]
          .sort((a, b) => b - a)
          .map((stage, i) => (
            <View key={i} style={styles.square}>
              <PlantStage stage={stage} size={SQUARE} testID="level-square" hidden />
            </View>
          ))}
      </View>
    </View>
  );
}

// One deck of the plan (Figma "Deck row · edge to edge"). `trailing` replaces the arrow (the drag handle in edit mode).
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
      <View style={styles.arrow}>
        <Icon name="next" size={16} color={colors.muted} />
      </View>
    </Pressable>
  );
}

type Props = {
  plan: Plan;
  topInset?: number; // the status bar, when the band is the top of the screen
  bottomSpace?: number; // room under the last row (a floating tab bar, a button)
  onOpenDeck?: (deck: PlanDeck) => void; // left out: the rows open nothing (the onboarding pop-up)
  onEdit?: () => void; // left out: no Edit in the strip
  onNewDeck?: () => void; // round 5 (Figma D1): the last row, "+ New deck"; left out in the onboarding pop-up
};

// The learner's plan as a picture of data (Figma D1): band, strip, rows. It knows nothing about navigation or the
// server: the Decks tab and the onboarding pop-up both give it a `Plan`.
export function PlanView({ plan, topInset = 0, bottomSpace = 0, onOpenDeck, onEdit, onNewDeck }: Props) {
  const t = useT();
  return (
    <View style={styles.root}>
      <PlanBand plan={plan} topInset={topInset} />
      <PlanStrip label={t('decks.strip.title', { count: plan.decks.length })} action={onEdit ? t('decks.strip.edit') : undefined} onAction={onEdit} />
      <ScrollView testID="plan-rows" style={styles.list} contentContainerStyle={{ paddingBottom: bottomSpace }}>
        {plan.decks.map((deck) => (
          <DeckRow key={deck.id} deck={deck} onPress={onOpenDeck ? () => onOpenDeck(deck) : undefined} />
        ))}
        {onNewDeck ? <NewDeckRow onPress={onNewDeck} /> : null}
      </ScrollView>
    </View>
  );
}

// Figma D1: the last row of Decks. A dashed green frame with a plus, "New deck" and "Make your own deck with Kai".
function NewDeckRow({ onPress }: { onPress(): void }) {
  const t = useT();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('decks.newDeck.title')} accessibilityHint={t('decks.newDeck.line')} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <View style={[styles.newFrame, { width: FRAME_ROW, height: FRAME_ROW }]}>
        <Icon name="plus" size={24} color={colors.greenText} />
      </View>
      <View style={styles.texts}>
        <Text style={[type.bodyStrong, styles.green]}>{t('decks.newDeck.title')}</Text>
        <Text style={[type.caption, styles.muted]}>{t('decks.newDeck.line')}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  newFrame: { marginLeft: space[12], alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: colors.button, borderRadius: radius.sheet, backgroundColor: colors.greenBg },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
  band: { backgroundColor: colors.greenBg, paddingHorizontal: layout.sideMargin, paddingBottom: space[12] + 2, gap: space[8] },
  bandTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[8] },
  bar: { height: 8, borderRadius: radius.pill, backgroundColor: colors.surface, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: radius.pill, backgroundColor: colors.button },
  strip: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[12], paddingHorizontal: layout.sideMargin, backgroundColor: colors.canvas, borderBottomWidth: 1, borderBottomColor: colors.divider },
  stripLabel: { flexShrink: 1 },
  stripAction: { height: 44, justifyContent: 'center' },
  list: { flex: 1 },
  row: { height: DECK_ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowPressed: { backgroundColor: colors.canvas },
  frame: { padding: FRAME_PAD, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sheet, backgroundColor: colors.surface },
  frameInRow: { marginLeft: space[12] },
  picture: { borderRadius: radius.control, overflow: 'hidden', backgroundColor: colors.canvas },
  pictureEmpty: { alignItems: 'center', justifyContent: 'center' },
  pictureUnder: { position: 'absolute', top: FRAME_PAD, left: FRAME_PAD }, // under the picture that loads, in the same place
  texts: { flex: 1, paddingLeft: space[12] + 2, paddingRight: space[12], gap: 2 },
  // Under the deck's name, on the same edge as the name and the squares, in every app language.
  line: { textAlign: 'left' },
  chain: { flexDirection: 'row', gap: 3, paddingTop: space[4], height: SQUARE + space[4], overflow: 'hidden' },
  square: { width: SQUARE, height: SQUARE, flexShrink: 1 },
  arrow: { width: 16 + layout.sideMargin, alignItems: 'flex-start' },
});
