import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import type { Estimate } from '@/api/client';
import { api } from '@/auth/boot';
import { Text } from '@/components/app-text';
import { LoadError, Loading } from '@/components/load-state';
import { PlantStage } from '@/components/plant-stage';
import { QuestionScreen } from '@/components/question-screen';
import { useLoad } from '@/components/use-load';
import { useLanguage, useT } from '@/i18n';
import { languageNameIn } from '@/i18n/language-names';
import { languageValue, stepFor } from '@/onboarding/flow';
import { levelStage } from '@/onboarding/level-stage';
import { getAnswers, setAnswers } from '@/onboarding/store';
import { colors, radius, space, type } from '@/theme/theme';
import { Kai } from '@/kai/kai';

const COUNT_MS = 1500;
const SEED = 48; // Figma O7b
const PILL_PLANT = 22; // Figma O7 level pill
const GUESS_TOP = 160; // Figma O7c: the title at y 380, under where Kai stands
const fmt = (n: number) => n.toLocaleString('en-US');

// O7 Your estimate (docs/vocab-engine.md 1.5–1.6), with the "Try again" screen for guessers first.
export default function EstimateScreen() {
  const t = useT();
  const router = useRouter();
  const language = getAnswers().learning;
  const app = useLanguage();
  const languageName = language ? languageNameIn(language.code ?? language.name, app) : ''; // in the app's language
  const load = useCallback(() => {
    const { learning, known, level } = getAnswers();
    // The pick goes with it (b20-level-fit): the server says where the plan starts (`planLevel`).
    return api.fetchEstimate(learning ? languageValue(learning) : '', known, level ?? undefined);
  }, []);
  const { data: estimate, failed, retry } = useLoad<Estimate>(load);
  const [showAnyway, setShowAnyway] = useState(false);
  // Many made-up words ticked: offer a redo once. A second unreliable try just shows the number.
  const askRedo = !!estimate && !estimate.reliable && !getAnswers().retried && !showAnyway;

  if (askRedo) {
    return (
      <QuestionScreen
        step={stepFor('estimate')}
        button={{
          label: t('common.tryAgain'),
          onPress: () => {
            setAnswers({ known: { A: [], B: [] }, retried: true });
            router.dismissTo('/onboarding/word-test?page=A');
          },
        }}
        link={{ label: t('onboarding.estimate.showResult'), onPress: () => setShowAnyway(true) }}>
        {/* Figma O7c: the title and line centered, lower on the page (Kai's place above them). */}
        <View style={styles.guess}>
          <Text accessibilityRole="header" style={[type.title, styles.ink, styles.center]}>
            {t('onboarding.estimate.guessTitle')}
          </Text>
          <Text style={[type.body, styles.muted, styles.center]}>{t('onboarding.estimate.guessLine', { n: estimate.fakesTicked })}</Text>
        </View>
      </QuestionScreen>
    );
  }

  return (
    <QuestionScreen
      step={stepFor('estimate')}
      button={{
        label: t('common.continue'),
        disabled: !estimate,
        onPress: () => {
          setAnswers({ estimate });
          router.push('/onboarding/goal');
        },
      }}>
      <View style={styles.header}>
        {/* Kai's pose image; the animated Kai comes with the kai-character change. */}
        <View style={styles.kai}>
          <Kai state="celebrate" size={styles.kai.width} appear />
        </View>
        {failed ? (
          <LoadError message={t('onboarding.estimate.countFailed')} onRetry={retry} />
        ) : !estimate ? (
          <Loading label={t('onboarding.estimate.counting')} />
        ) : estimate.startingFresh ? (
          <>
            <Text accessibilityRole="header" style={[type.title, styles.ink, styles.center]}>
              {t('onboarding.estimate.freshTitle')}
            </Text>
            <Text style={[type.body, styles.muted, styles.center]}>{t('onboarding.estimate.freshLine', { language: languageName })}</Text>
            {/* Figma O7b: a seed, the start of every word. */}
            <PlantStage testID="estimate-seed" stage={0} size={SEED} hidden bare />
          </>
        ) : (
          <>
            <Text style={[type.label, styles.muted]}>{t('onboarding.estimate.known')}</Text>
            <View style={styles.numberRow}>
              {estimate.plus ? null : <Text style={[type.bigNumber, styles.number]}>≈</Text>}
              <CountUp to={estimate.words} plus={estimate.plus} />
            </View>
            <Text style={[type.body, styles.muted, styles.center]}>{t('onboarding.estimate.outOf', { n: fmt(estimate.outOf), language: languageName })}</Text>
            <View style={styles.pill}>
              <PlantStage testID="estimate-level-plant" stage={levelStage(estimate.cefr)} size={PILL_PLANT} hidden bare />
              <Text style={[type.bodyStrong, styles.pillText]}>{t('onboarding.estimate.level', { level: estimate.cefr })}</Text>
            </View>
            {/* b20-level-fit: the plan starts between the pick and the test. Only the server decides it. */}
            {estimate.planLevel && estimate.planLevel !== estimate.cefr ? (
              <Text testID="estimate-plan-level" style={[type.caption, styles.muted, styles.center]}>
                {t('onboarding.estimate.planStarts', { level: estimate.planLevel })}
              </Text>
            ) : null}
            {estimate.fakesTicked > 0 ? (
              <Text style={[type.caption, styles.muted, styles.center]}>{t('onboarding.estimate.lowered')}</Text>
            ) : null}
            <Text style={[type.caption, styles.muted, styles.center]}>{t('onboarding.estimate.note')}</Text>
          </>
        )}
      </View>
    </QuestionScreen>
  );
}

// The number counts up from 0 in about 1.5 s (engine 1.6).
function CountUp({ to, plus }: { to: number; plus: boolean }) {
  const [value] = useState(() => new Animated.Value(0));
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = value.addListener(({ value: v }) => setShown(Math.round(v)));
    Animated.timing(value, { toValue: to, duration: COUNT_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => setShown(to));
    return () => {
      value.removeListener(id);
      value.stopAnimation();
    };
  }, [to, value]);
  const done = shown === to;
  // Rounded steps while counting, the real number at the end.
  const text = done ? `${fmt(to)}${plus ? '+' : ''}` : fmt(Math.round(shown / 10) * 10);
  return (
    <Text accessibilityLabel={`${fmt(to)}${plus ? '+' : ''}`} style={[type.bigNumber, styles.number]}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: space[12] },
  guess: { gap: space[8], paddingTop: GUESS_TOP },
  kai: { width: 152, height: 104, marginBottom: space[16] },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  center: { textAlign: 'center' },
  // Figma O7: "≈ 1,800" in one line, Paper/Big number in green.
  numberRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  number: { color: colors.button },
  // Figma "level pill": mint with a pale green edge, a young plant and bold green text.
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[8],
    paddingLeft: 14,
    paddingRight: space[16],
    paddingVertical: space[8],
    marginTop: space[16],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.knowTint,
    backgroundColor: colors.greenBg,
  },
  pillText: { color: colors.greenText },
});
