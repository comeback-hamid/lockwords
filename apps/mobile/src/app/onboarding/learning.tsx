import { useRouter } from 'expo-router';

import { useT } from '@/i18n';
import { stepFor } from '@/onboarding/flow';
import { LanguageScreen } from '@/onboarding/language-screen';
import { getAnswers, setAnswers } from '@/onboarding/store';

// O1 I'm learning (+ O1b Other).
export default function LearningScreen() {
  const t = useT();
  const router = useRouter();
  return (
    <LanguageScreen
      title={t('onboarding.learning.title')}
      step={stepFor('learning')}
      back={false}
      initial={getAnswers().learning}
      onContinue={(learning) => {
        // A new language means the old word test and estimate no longer fit.
        setAnswers({ learning, wordTest: null, known: { A: [], B: [] }, estimate: null, retried: false });
        router.push('/onboarding/speaks');
      }}
    />
  );
}
