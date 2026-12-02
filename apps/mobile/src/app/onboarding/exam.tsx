import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { OptionBox } from '@/components/option-box';
import { QuestionScreen } from '@/components/question-screen';
import { useT, type TextKey } from '@/i18n';
import { stepFor } from '@/onboarding/flow';
import { getAnswers, setAnswers, type Answers } from '@/onboarding/store';
import { colors } from '@/theme/theme';

type Exam = NonNullable<Answers['exam']>;
const EXAMS: { value: Exam; text: TextKey; icon: IconName }[] = [
  { value: 'ielts', text: 'onboarding.exam.ielts', icon: 'travel' },
  { value: 'toefl', text: 'onboarding.exam.toefl', icon: 'work' },
  { value: 'gre', text: 'onboarding.exam.gre', icon: 'globe' },
  { value: 'cambridge', text: 'onboarding.exam.cambridge', icon: 'people' },
  { value: 'other', text: 'common.other', icon: 'pencil' },
];

// O8c Which exam? Only after the goal "Pass an exam".
export default function ExamScreen() {
  const t = useT();
  const router = useRouter();
  const [exam, setExam] = useState(getAnswers().exam);
  return (
    <QuestionScreen
      step={stepFor('exam')}
      title={t('onboarding.exam.title')}
      button={{
        label: t('common.continue'),
        disabled: !exam,
        onPress: () => {
          setAnswers({ exam });
          router.push('/onboarding/words-a-day');
        },
      }}>
      <OptionBox<Exam> value={exam} onChange={setExam} options={EXAMS.map((e) => ({ value: e.value, label: t(e.text), leading: (selected: boolean) => <Icon name={e.icon} color={selected ? colors.greenText : colors.text2} /> }))} />
    </QuestionScreen>
  );
}
