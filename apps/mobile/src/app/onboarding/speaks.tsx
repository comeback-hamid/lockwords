import { useRouter } from 'expo-router';

import { useLanguage, useT } from '@/i18n';
import { languageNameIn } from '@/i18n/language-names';
import { stepFor } from '@/onboarding/flow';
import { guessChoice } from '@/onboarding/languages';
import { LanguageScreen } from '@/onboarding/language-screen';
import { getAnswers, setAnswers, type LanguageChoice } from '@/onboarding/store';
import { warmKaiScript } from '@/onboarding/warm-script';

// Same language = same code, or the same typed name.
const same = (a: LanguageChoice, b: LanguageChoice) => (a.code && b.code ? a.code === b.code : !a.code && !b.code && a.name.trim().toLowerCase() === b.name.trim().toLowerCase());

// O1c "What is your mother tongue?" (b20: Hamid's words; it starts with our guess picked). The language being learned
// is blocked. Then the four intro cards.
export default function SpeaksScreen() {
  const t = useT();
  const app = useLanguage();
  const router = useRouter();
  const learning = getAnswers().learning;
  return (
    <LanguageScreen
      title={t('onboarding.speaks.title')}
      step={stepFor('speaks')}
      back
      initial={getAnswers().speaks ?? guessChoice(learning)}
      blocked={(choice) => (learning && same(choice, learning) ? t('onboarding.speaks.blocked', { language: languageNameIn(learning.code ?? learning.name, app) }) : null)}
      onContinue={(speaks) => {
        setAnswers({ speaks });
        warmKaiScript(speaks, learning);
        router.push('/onboarding/cards'); // the intro cards come after the languages (b20)
      }}
    />
  );
}
