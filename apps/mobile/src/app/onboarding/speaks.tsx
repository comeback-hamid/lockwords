import { useRouter } from 'expo-router';

import { useT } from '@/i18n';
import { stepFor } from '@/onboarding/flow';
import { phoneChoice } from '@/onboarding/languages';
import { LanguageScreen } from '@/onboarding/language-screen';
import { getAnswers, setAnswers, type LanguageChoice } from '@/onboarding/store';
import { warmKaiScript } from '@/onboarding/warm-script';

// Same language = same code, or the same typed name.
const same = (a: LanguageChoice, b: LanguageChoice) => (a.code && b.code ? a.code === b.code : !a.code && !b.code && a.name.trim().toLowerCase() === b.name.trim().toLowerCase());

// O1c I speak. The language being learned is blocked.
export default function SpeaksScreen() {
  const t = useT();
  const router = useRouter();
  const learning = getAnswers().learning;
  return (
    <LanguageScreen
      title={t('onboarding.speaks.title')}
      step={stepFor('speaks')}
      back
      initial={getAnswers().speaks ?? phoneChoice(learning)}
      blocked={(choice) => (learning && same(choice, learning) ? t('onboarding.speaks.blocked', { language: learning.name }) : null)}
      onContinue={(speaks) => {
        setAnswers({ speaks });
        warmKaiScript(speaks, learning);
        router.push('/onboarding/level');
      }}
    />
  );
}
