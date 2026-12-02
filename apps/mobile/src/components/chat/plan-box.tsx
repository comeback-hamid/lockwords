import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Plan, PlanDeck } from '@/api/client';
import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { colors, layout, radius, space, type } from '@/theme/theme';
import { shownTitle } from '@/i18n/app-language';

// "1,000": the same grouping in every phone language, as in Figma.
const count = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// The first deck the learner will practice: the first deck of the plan itself (single-word decks come before it in the list).
export const firstDeck = (plan: Pick<Plan, 'decks'>): PlanDeck | null => plan.decks.find((d) => d.kind === 'plan') ?? plan.decks[0] ?? null;

// Figma O10f "Your plan is ready": the plan box in the chat. The numbers, the sentence the server wrote for this
// learner, the first deck with its picture, and "Show the plan". With the translation switch on, the deck's title
// shows in the learner's language under it.
export function PlanBox({ plan, showTranslation = false, onShowPlan }: { plan: Plan; showTranslation?: boolean; onShowPlan(): void }) {
  const t = useT();
  const deck = firstDeck(plan);
  const numbers = [
    { n: count(plan.deckCount), label: t('onboarding.plan.decks') },
    { n: count(plan.goalWords), label: t('onboarding.plan.words') },
    { n: count(plan.wordsPerDay), label: t('onboarding.plan.aDay') },
  ];
  return (
    <View testID="plan-box" style={styles.box}>
      <View style={styles.band}>
        <Text accessibilityRole="header" style={[type.headline, styles.ink]}>
          {t('onboarding.plan.title', { goal: count(plan.goalWords) })}
        </Text>
        {plan.sentence ? <LangText style={[type.callout, styles.green]}>{plan.sentence}</LangText> : null}
      </View>
      <View style={styles.numbers}>
        {numbers.map((x, i) => (
          <View key={x.label} style={[styles.number, ALIGN[i]]} accessible accessibilityLabel={`${x.n} ${x.label}`}>
            <Text style={[type.title, styles.ink]}>{x.n}</Text>
            <Text style={[type.labelTag, styles.muted]}>{x.label}</Text>
          </View>
        ))}
      </View>
      {deck ? (
        <View testID="plan-first-deck" style={styles.deck}>
          {deck.pictureUrl ? (
            <Image testID="plan-first-deck-picture" source={{ uri: deck.pictureUrl }} style={styles.picture} contentFit="cover" />
          ) : (
            <View testID="plan-first-deck-no-picture" style={[styles.picture, styles.noPicture]}>
              <Icon name="deck" size={24} color={colors.subtle} />
            </View>
          )}
          <View style={styles.deckText}>
            <Text style={[type.labelTag, styles.green]}>{t('onboarding.plan.firstDeck')}</Text>
            <LangText style={[type.bodyStrong, styles.ink]} numberOfLines={2}>
              {shownTitle(deck)}
            </LangText>
            {showTranslation && deck.titleTranslation && deck.titleTranslation !== shownTitle(deck) ? (
              <LangText style={[type.caption, styles.muted]} numberOfLines={1}>
                {deck.titleTranslation}
              </LangText>
            ) : null}
            <Text style={[type.caption, styles.muted]}>{t('onboarding.plan.firstDeckLine', { words: t('common.words', { count: deck.wordCount }) })}</Text>
          </View>
        </View>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel={t('onboarding.plan.show')} onPress={onShowPlan} style={({ pressed }) => [styles.show, pressed && styles.pressed]}>
        <Text style={[type.button, styles.ink]}>{t('onboarding.plan.show')}</Text>
      </Pressable>
    </View>
  );
}

// Figma O10f: the three numbers stand left, in the middle and right.
const ALIGN = [{ alignItems: 'flex-start' }, { alignItems: 'center' }, { alignItems: 'flex-end' }] as const;
const DECK_ROW = 72;

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', borderRadius: radius.sheet, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
  band: { backgroundColor: colors.greenBg, padding: space[16], gap: space[8] },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
  numbers: { flexDirection: 'row', paddingHorizontal: space[16], paddingVertical: space[12], borderBottomWidth: 1, borderBottomColor: colors.divider },
  number: { flex: 1, gap: 2 },
  // The first deck looks like a row of the Decks tab: a square picture flush to the left edge, a line under it.
  deck: { flexDirection: 'row', alignItems: 'center', gap: space[12], minHeight: DECK_ROW, paddingRight: space[16], borderBottomWidth: 1, borderBottomColor: colors.divider, marginBottom: space[12] },
  picture: { width: DECK_ROW, alignSelf: 'stretch', minHeight: DECK_ROW, backgroundColor: colors.canvas },
  noPicture: { alignItems: 'center', justifyContent: 'center' },
  deckText: { flex: 1, gap: 2, paddingVertical: space[8] },
  show: { height: layout.buttonHeight - 8, marginHorizontal: space[16], marginBottom: space[16], alignItems: 'center', justifyContent: 'center', borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.canvas },
});
