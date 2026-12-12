import { useRouter } from 'expo-router';
import { useState } from 'react';

import { track } from '@/analytics';
import { OptionBox } from '@/components/option-box';
import { QuestionScreen } from '@/components/question-screen';
import { useLanguage, useT } from '@/i18n';
import { languageNameIn } from '@/i18n/language-names';
import { afterLevel, stepFor, suggestedAppLanguage } from '@/onboarding/flow';
import { getAnswers, setAnswers } from '@/onboarding/store';

type Which = 'native' | 'target';

// O3b "Keep going in Persian?" (b20-language-guess, Hamid 2026-12-12): right after the level, the learner says whether
// the app keeps going in their own language or switches to the one they learn. Both languages are named, never
// "target language". The level picks the start (own language for Brand new and Beginner); the pick is saved as the
// profile's App language and wins over that rule (docs/product.md 7.1, 7.6). Shown only when both languages have app
// texts (`asksAppLanguage`); until Continue the app stays in the learner's own language.
export default function AppLanguageScreen() {
  const t = useT();
  const app = useLanguage();
  const router = useRouter();
  const { speaks, learning, level, appLanguage } = getAnswers();
  const suggested = suggestedAppLanguage(level);
  const [pick, setPick] = useState<Which>(appLanguage ?? suggested);
  const own = speaks ? languageNameIn(speaks.code ?? speaks.name, app) : '';
  const learned = learning ? languageNameIn(learning.code ?? learning.name, app) : '';
  return (
    <QuestionScreen
      step={stepFor('app-language')}
      title={t('onboarding.appLanguage.title', { language: own })}
      button={{
        label: t('common.continue'),
        onPress: () => {
          setAnswers({ appLanguage: pick }); // the app switches at once (useOnboardingLanguage)
          track('onboarding_app_language_pick', { pick, suggested });
          router.push(afterLevel(level ?? 'beginner'));
        },
      }}>
      <OptionBox<Which>
        value={pick}
        onChange={setPick}
        options={[
          { value: 'native', label: t('onboarding.appLanguage.keep', { language: own }) },
          { value: 'target', label: t('onboarding.appLanguage.switch', { language: learned }) },
        ]}
      />
    </QuestionScreen>
  );
}
