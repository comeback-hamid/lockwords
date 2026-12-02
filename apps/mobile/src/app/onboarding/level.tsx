import { useRouter } from 'expo-router';
import { useState } from 'react';

import type { Profile } from '@/api/client';
import { LevelMark, OptionBox } from '@/components/option-box';
import { QuestionScreen } from '@/components/question-screen';
import { useT, type TextKey } from '@/i18n';
import { afterLevel, stepFor } from '@/onboarding/flow';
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
  return (
    <QuestionScreen
      step={stepFor('level')}
      title={t('onboarding.level.title', { language: getAnswers().learning?.name ?? '' })}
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
      <OptionBox<Profile['level']> value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l.value, label: t(l.text), description: t(l.note), leading: <LevelMark n={l.n} /> }))} />
    </QuestionScreen>
  );
}
