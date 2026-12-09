import { useRouter } from 'expo-router';

import { useT } from '@/i18n';
import { stepFor } from '@/onboarding/flow';
import { LanguageScreen } from '@/onboarding/language-screen';
import { getAnswers, setAnswers } from '@/onboarding/store';

// O1 I'm learning (+ O1b Other). Figma 6062:10232: a back arrow and the account link under Continue. The link opens
// "Welcome back" (Figma O0-L), as on the welcome screen; `/login` is the log in from Profile (P3).
export default function LearningScreen() {
  const t = useT();
  const router = useRouter();
  return (
    <LanguageScreen
      title={t('onboarding.learning.title')}
      step={stepFor('learning')}
      // Back to the intro cards when they are there; none when O1 is the first page (a learner who comes back).
      back={router.canGoBack()}
      link={{ label: t('onboarding.welcome.haveAccount'), onPress: () => router.push('/welcome-back') }}
      initial={getAnswers().learning}
      onContinue={(learning) => {
        // A new language means the old word test and estimate no longer fit.
        setAnswers({ learning, wordTest: null, known: { A: [], B: [] }, estimate: null, retried: false });
        router.push('/onboarding/speaks');
      }}
    />
  );
}
