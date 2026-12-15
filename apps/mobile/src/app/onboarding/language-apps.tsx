import { useRouter } from 'expo-router';
import { useState } from 'react';

import { OptionBox } from '@/components/option-box';
import { QuestionScreen } from '@/components/question-screen';
import { useT, type TextKey } from '@/i18n';
import { stepFor } from '@/onboarding/flow';
import { getAnswers, setAnswers, type Answers } from '@/onboarding/store';

type LanguageApps = NonNullable<Answers['languageApps']>;
const ANSWERS: { value: LanguageApps; text: TextKey }[] = [
  { value: 'none', text: 'onboarding.languageApps.none' },
  { value: 'one', text: 'onboarding.languageApps.one' },
  { value: 'two_or_three', text: 'onboarding.languageApps.twoOrThree' },
  { value: 'four_or_more', text: 'onboarding.languageApps.fourOrMore' },
];

// How many language apps are on your phone? (Hamid, 2026-12-14; Figma V3 O8b 6160:9816). After the goal or the exam.
export default function LanguageAppsScreen() {
  const t = useT();
  const router = useRouter();
  const [answer, setAnswer] = useState(getAnswers().languageApps);
  return (
    <QuestionScreen
      step={stepFor('language-apps')}
      title={t('onboarding.languageApps.title')}
      button={{
        label: t('common.continue'),
        disabled: !answer,
        onPress: () => {
          setAnswers({ languageApps: answer });
          router.push('/onboarding/would-pay');
        },
      }}>
      <OptionBox<LanguageApps> value={answer} onChange={setAnswer} options={ANSWERS.map((a) => ({ value: a.value, label: t(a.text) }))} />
    </QuestionScreen>
  );
}
