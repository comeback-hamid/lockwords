import { Pressable, StyleSheet, View } from 'react-native';

import type { Plan, PlanDeck } from '@/api/client';
import { Text } from '@/components/app-text';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { colors, radius, sheetShadow, space, type } from '@/theme/theme';

const SHOW = 54; // Figma Button/Secondary

// "1,000": the same grouping in every phone language, as in Figma.
const count = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// The first deck the learner will practice: the first deck of the plan itself (single-word decks come before it in the list).
export const firstDeck = (plan: Pick<Plan, 'decks'>): PlanDeck | null => plan.decks.find((d) => d.kind === 'plan') ?? plan.decks[0] ?? null;

// Figma O10f "Your plan is ready": the plan box in the chat. The numbers, the sentence the server wrote for this
// learner, the first deck, and "Show the plan". Every text is one line (round 2): with the chat's
// translation switch on the deck's name is the one in the learner's language, with it off the one in the learned
// language. The labels follow the language around the box (`TextLanguage` in the chat).
// dailyMinutes (b20-practice-minutes): the learner's daily minimum, shown where the words a day were.
export function PlanBox({ plan, dailyMinutes = 4, showTranslation = false, onShowPlan }: { plan: Plan; dailyMinutes?: number; showTranslation?: boolean; onShowPlan(): void }) {
  const t = useT();
  const deck = firstDeck(plan);
  const numbers = [
    { n: count(plan.deckCount), label: t('onboarding.plan.decks') },
    { n: count(plan.goalWords), label: t('onboarding.plan.words') },
    { n: '', label: t('onboarding.plan.minutes', { minutes: dailyMinutes }) }, // b20: was "10 A DAY"
  ];
  return (
    <View testID="plan-box" style={styles.box}>
      <View style={styles.band}>
        <Text accessibilityRole="header" style={[type.heading, styles.ink]}>
          {t('onboarding.plan.title', { goal: count(plan.goalWords) })}
        </Text>
        {plan.sentence ? <LangText style={[type.small, styles.goal]}>{plan.sentence}</LangText> : null}
      </View>
      <View style={styles.body}>
        {/* Figma: one mono line, "40 DECKS · 1,000 WORDS · AT LEAST 4 MIN A DAY". */}
        <Text style={[type.label, styles.green]}>
          {numbers.map((x, i) => (
            <Text key={x.label}>
              {i > 0 ? ' · ' : ''}
              {x.n ? <Text>{x.n}</Text> : null}
              {x.n ? ' ' : ''}
              <Text>{x.label}</Text>
            </Text>
          ))}
        </Text>
        {deck ? (
          // Figma "first deck": a beige box, no picture.
          <View testID="plan-first-deck" style={styles.deck}>
            <Text style={[type.labelTag, styles.muted]}>{t('onboarding.plan.firstDeck')}</Text>
            <LangText style={[type.bodyStrong, styles.ink]} numberOfLines={2}>
              {showTranslation && deck.titleTranslation?.trim() ? deck.titleTranslation : deck.title}
            </LangText>
            <Text style={[type.caption, styles.muted]}>{t('onboarding.plan.firstDeckLine', { words: t('common.words', { count: deck.wordCount }) })}</Text>
          </View>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel={t('onboarding.plan.show')} onPress={onShowPlan} style={({ pressed }) => [styles.show, pressed && styles.pressed]}>
          <Text style={[type.button, styles.ink]}>{t('onboarding.plan.show')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Figma O10f plan card: a mint band (title, the goal line), then the numbers, the first deck and "Show the plan".
  box: { alignSelf: 'stretch', borderRadius: radius.sheet, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
  band: { backgroundColor: colors.greenBg, paddingHorizontal: space[16], paddingVertical: 14, gap: space[4] },
  body: { paddingHorizontal: space[16], paddingTop: 14, paddingBottom: space[16], gap: space[12] },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  green: { color: colors.button },
  goal: { color: colors.text2 },
  deck: { gap: 2, paddingHorizontal: space[12], paddingVertical: 10, borderRadius: 14, backgroundColor: colors.chip },
  // Figma Button/Secondary.
  show: { height: SHOW, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control, backgroundColor: colors.surface, ...sheetShadow },
  pressed: { backgroundColor: colors.canvas },
});
