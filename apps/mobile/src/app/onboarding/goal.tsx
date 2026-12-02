import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import type { Profile } from '@/api/client';
import { Icon, type IconName } from '@/components/icon';
import { OptionBox } from '@/components/option-box';
import { QuestionScreen } from '@/components/question-screen';
import { TextField } from '@/components/text-field';
import { useT, type TextKey } from '@/i18n';
import { afterGoal, stepFor } from '@/onboarding/flow';
import { getAnswers, setAnswers } from '@/onboarding/store';
import { colors, space } from '@/theme/theme';

const GOALS: { value: Profile['goal']; text: TextKey; icon: IconName }[] = [
  { value: 'travel', text: 'onboarding.goal.travel', icon: 'travel' },
  { value: 'work', text: 'onboarding.goal.work', icon: 'work' },
  { value: 'move_abroad', text: 'onboarding.goal.moveAbroad', icon: 'globe' },
  { value: 'family_friends', text: 'onboarding.goal.familyFriends', icon: 'people' },
  { value: 'brain', text: 'onboarding.goal.brain', icon: 'bulb' },
  { value: 'school', text: 'onboarding.goal.school', icon: 'school' },
  { value: 'exam', text: 'onboarding.goal.exam', icon: 'school' },
  { value: 'other', text: 'common.other', icon: 'pencil' },
];

// O8 Goal. "Pass an exam" leads to Which exam? (O8c). Other opens the "Your reason" box (Figma O8b).
export default function GoalScreen() {
  const t = useT();
  const router = useRouter();
  const [goal, setGoal] = useState(getAnswers().goal);
  const [other, setOther] = useState(getAnswers().goalOther);
  const ready = goal !== null && (goal !== 'other' || other.trim() !== '');
  return (
    <QuestionScreen
      step={stepFor('goal')}
      title={t('onboarding.goal.title')}
      button={{
        label: t('common.continue'),
        disabled: !ready,
        onPress: () => {
          setAnswers({ goal, goalOther: other });
          if (goal) router.push(afterGoal(goal));
        },
      }}>
      <View style={{ gap: space[16] }}>
        <OptionBox<Profile['goal']>
          value={goal}
          onChange={setGoal}
          options={GOALS.map((g) => ({ value: g.value, label: t(g.text), leading: (selected: boolean) => <Icon name={g.icon} color={selected ? colors.greenText : colors.text2} /> }))}
        />
        {goal === 'other' ? <TextField label={t('onboarding.goal.reason')} accessibilityLabel={t('onboarding.goal.reason')} value={other} onChangeText={setOther} maxLength={80} /> : null}
      </View>
    </QuestionScreen>
  );
}
