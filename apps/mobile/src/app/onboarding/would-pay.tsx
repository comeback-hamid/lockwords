import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { OptionBox } from '@/components/option-box';
import { QuestionScreen } from '@/components/question-screen';
import { useT, type TextKey } from '@/i18n';
import { aiPageHidden, askAiPageAgain } from '@/onboarding/ai-permission';
import { stepFor } from '@/onboarding/flow';
import { getAnswers, setAnswers, type Answers } from '@/onboarding/store';

type WouldPay = NonNullable<Answers['wouldPay']>;
const ANSWERS: { value: WouldPay; text: TextKey }[] = [
  { value: 'yes', text: 'onboarding.wouldPay.yes' },
  { value: 'maybe', text: 'onboarding.wouldPay.maybe' },
  { value: 'already_pays', text: 'onboarding.wouldPay.alreadyPays' },
  { value: 'no', text: 'onboarding.wouldPay.no' },
];

// Would you pay for an app that does only one thing: grow your vocabulary? (Hamid, 2026-12-14; "only" since
// 2026-12-23; Figma V3 O8c 6160:9898). Then the AI permission, then the promise.
export default function WouldPayScreen() {
  const t = useT();
  const router = useRouter();
  const [answer, setAnswer] = useState(getAnswers().wouldPay);
  useEffect(askAiPageAgain, []); // does the server want the AI page? Usually known since the start
  return (
    <QuestionScreen
      step={stepFor('would-pay')}
      title={t('onboarding.wouldPay.title')}
      button={{
        label: t('common.continue'),
        disabled: !answer,
        onPress: () => {
          setAnswers({ wouldPay: answer });
          router.push(aiPageHidden() ? '/onboarding/minutes' : '/ai-permission'); // who gets what the learner writes, and a yes, before anything is saved
        },
      }}>
      <OptionBox<WouldPay> value={answer} onChange={setAnswer} options={ANSWERS.map((a) => ({ value: a.value, label: t(a.text) }))} />
    </QuestionScreen>
  );
}
