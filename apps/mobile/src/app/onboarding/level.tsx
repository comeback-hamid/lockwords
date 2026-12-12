import { useRouter } from 'expo-router';
import { useState } from 'react';

import type { Profile } from '@/api/client';

import { OptionBox } from '@/components/option-box';
import { PlantStage } from '@/components/plant-stage';
import { QuestionScreen } from '@/components/question-screen';
import { useLanguage, useT, type TextKey } from '@/i18n';
import { languageNameIn } from '@/i18n/language-names';
import { afterLevelPage, stepFor } from '@/onboarding/flow';
import { getAnswers, setAnswers } from '@/onboarding/store';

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
  const { learning } = getAnswers();
  const shown = useLanguage();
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
          // A new level asks "Keep going in …?" again, with that level's suggestion (b20).
          const again = level !== getAnswers().level ? { appLanguage: null } : {};
          setAnswers(level === 'brand_new' ? { level, known: { A: [], B: [] }, estimate: null, retried: false, ...again } : { level, ...again });
          router.push(afterLevelPage(getAnswers()));
        },
      }}>
      <OptionBox<Profile['level']> value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l.value, label: t(l.text), description: t(l.note), leading: <PlantStage testID={`level-plant-${l.n}`} stage={l.n} size={LEVEL_PLANT} hidden /> }))} />
    </QuestionScreen>
  );
}

// Figma V3 O3: a plant stage per level (seed → flower), not the V2 level squares (docs/product.md 7.0).
const LEVEL_PLANT = 28;
