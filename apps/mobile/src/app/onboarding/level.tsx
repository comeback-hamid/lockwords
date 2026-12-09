import { useRouter } from 'expo-router';
import { useState } from 'react';

import type { Profile } from '@/api/client';
import { StyleSheet } from 'react-native';

import { Text } from '@/components/app-text';
import { OptionBox } from '@/components/option-box';
import { PlantStage } from '@/components/plant-stage';
import { QuestionScreen } from '@/components/question-screen';
import { useLanguage, useT, type TextKey } from '@/i18n';
import { appLanguageFor, whichAppLanguage } from '@/i18n/app-language';
import { languageNameIn } from '@/i18n/language-names';
import { afterLevel, stepFor } from '@/onboarding/flow';
import { getAnswers, setAnswers } from '@/onboarding/store';
import { colors, space, type } from '@/theme/theme';

const LEVELS: { value: Profile['level']; text: TextKey; note: TextKey; n: 0 | 1 | 2 | 3 | 4 }[] = [
  { value: 'brand_new', text: 'onboarding.level.brandNew', note: 'onboarding.level.brandNewNote', n: 0 },
  { value: 'beginner', text: 'onboarding.level.beginner', note: 'onboarding.level.beginnerNote', n: 1 },
  { value: 'some_basics', text: 'onboarding.level.someBasics', note: 'onboarding.level.someBasicsNote', n: 2 },
  { value: 'intermediate', text: 'onboarding.level.intermediate', note: 'onboarding.level.intermediateNote', n: 3 },
  { value: 'advanced', text: 'onboarding.level.advanced', note: 'onboarding.level.advancedNote', n: 4 },
];

// O3 Level.
export default function LevelScreen() {
  const t = useT();
  const router = useRouter();
  const [level, setLevel] = useState(getAnswers().level);
  // The app language follows the level from the next page on (docs/product.md 7.6). When the picked level changes it,
  // one line says so before Continue (UX review 2026-12-07, #2).
  const shown = useLanguage();
  const { speaks, learning } = getAnswers();
  const next = level ? appLanguageFor({ nativeLanguage: speaks ? (speaks.code ?? speaks.name) : null, learningLanguage: learning ? (learning.code ?? learning.name) : null, level }) : shown;
  const nextLanguage = whichAppLanguage({ level, appLanguage: null }) === 'native' ? speaks : learning;
  // Every language name is in the app's current language: "Tu nivel de inglés", not "Tu nivel de English".
  const nextName = nextLanguage ? languageNameIn(nextLanguage.code ?? nextLanguage.name, shown) : null;
  return (
    <QuestionScreen
      step={stepFor('level')}
      title={t('onboarding.level.title', { language: learning ? languageNameIn(learning.code ?? learning.name, shown) : '' })}
      button={{
        label: t('common.continue'),
        disabled: !level,
        onPress: () => {
          if (!level) return;
          // Brand new skips the test, so old test answers must not leak into the profile.
          setAnswers(level === 'brand_new' ? { level, known: { A: [], B: [] }, estimate: null, retried: false } : { level });
          router.push(afterLevel(level));
        },
      }}>
      <OptionBox<Profile['level']> value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l.value, label: t(l.text), description: t(l.note), leading: <PlantStage testID={`level-plant-${l.n}`} stage={l.n} size={LEVEL_PLANT} hidden /> }))} />
      {next !== shown && nextName ? <Text style={[type.callout, styles.note]}>{t('onboarding.level.switchNote', { language: nextName })}</Text> : null}
    </QuestionScreen>
  );
}

// Figma V3 O3: a plant stage per level (seed → flower), not the V2 level squares (docs/product.md 7.0).
const LEVEL_PLANT = 28;

const styles = StyleSheet.create({
  note: { color: colors.muted, marginTop: space[16] },
});
