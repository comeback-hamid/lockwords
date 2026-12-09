import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import type { Profile } from '@/api/client';
import { Icon } from '@/components/icon';
import { OptionBox } from '@/components/option-box';
import { QuestionScreen } from '@/components/question-screen';
import { TextField } from '@/components/text-field';
import { useT } from '@/i18n';
import { afterGoal, stepFor } from '@/onboarding/flow';
import { GOALS } from '@/onboarding/goals';
import { getAnswers, setAnswers } from '@/onboarding/store';
import { colors, space } from '@/theme/theme';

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
