import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { OptionBox } from '@/components/option-box';
import { QuestionScreen } from '@/components/question-screen';
import { useT, type TextKey } from '@/i18n';
import { stepFor } from '@/onboarding/flow';
import { getAnswers, setAnswers, type Answers } from '@/onboarding/store';
import { colors } from '@/theme/theme';

type Exam = NonNullable<Answers['exam']>;
// No icons: a plane or a briefcase says nothing about an exam. The names are enough. Only "Other" has the pencil (Figma O8c).
const EXAMS: { value: Exam; text: TextKey }[] = [
  { value: 'ielts', text: 'onboarding.exam.ielts' },
  { value: 'toefl', text: 'onboarding.exam.toefl' },
  { value: 'gre', text: 'onboarding.exam.gre' },
  { value: 'cambridge', text: 'onboarding.exam.cambridge' },
  { value: 'other', text: 'common.other' },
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
          router.push('/onboarding/language-apps');
        },
      }}>
      <OptionBox<Exam> value={exam} onChange={setExam} options={EXAMS.map((e) => ({ value: e.value, label: t(e.text), leading: e.value === 'other' ? otherPencil : undefined }))} />
    </QuestionScreen>
  );
}

const otherPencil = (selected: boolean) => (
  <View testID="exam-other-pencil">
    <Icon name="pencil" color={selected ? colors.greenText : colors.text2} />
  </View>
);
