import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api } from '@/auth/boot';
import { Text } from '@/components/app-text';
import { QuestionScreen } from '@/components/question-screen';
import { useT } from '@/i18n';
import { Kai } from '@/kai/kai';
import { setReminderMinutes } from '@/notifications/sync';
import { profileBody, stepFor } from '@/onboarding/flow';
import { getAnswers, setAnswers } from '@/onboarding/store';
import { saveSpeechLanguage } from '@/review/speech-language';
import { colors, space, type } from '@/theme/theme';

// b20-practice-minutes; Hamid, 2026-12-13: onboarding asks for 2 minutes a day, one page, only yes (it asked 4, then
// 3, then 2). The learner can raise it in Profile (2, 3 or 4).
const MINUTES = 2;
const KAI = 152;

// faster-plan part 2 (Hamid, 2026-12-12): the server starts the plan's skeleton from the saved profile while the
// learner answers Kai. Fire and forget: never awaited, no error shown, nothing stops if it fails.
function askForDraft() {
  try {
    void api.draftPlan().catch(() => undefined);
  } catch {
    // an api with no draftPlan: the plan is made the old way
  }
}

// O9 (b20): "Just 2 minutes a day?" Yes saves the whole profile with the minutes, then the Kai chat starts.
export default function MinutesScreen() {
  const t = useT();
  const router = useRouter();
  const minutes = MINUTES;
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async () => {
    setAnswers({ dailyMinutes: minutes });
    setSaving(true);
    setFailed(false);
    try {
      await api.saveProfile(profileBody(getAnswers()));
      askForDraft();
      await saveSpeechLanguage(getAnswers().learning?.code ?? null);
      void setReminderMinutes(minutes);
      router.push('/onboarding/kai'); // onboarding is marked finished when the first round opens
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <QuestionScreen
      step={stepFor('minutes')}
      message={failed ? t('onboarding.minutes.saveFailed') : undefined}
      button={{ label: t('onboarding.minutes.two.yes'), disabled: saving, onPress: () => void save() }}>
      <View style={styles.content}>
        {/* "Missing from 2.2" item 4: Hamid's picture comes later; Kai saying hello stands in. */}
        <View testID="minutes-picture" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.picture}>
          <Kai state="greeting" size={KAI} />
        </View>
        <Text accessibilityRole="header" style={[type.title, styles.title]}>
          {t('onboarding.minutes.two.title')}
        </Text>
        <Text style={[type.body, styles.line]}>{t('onboarding.minutes.two.line')}</Text>
      </View>
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[16], alignItems: 'center' },
  picture: { marginTop: space[24], marginBottom: space[8] },
  title: { color: colors.text, textAlign: 'center' },
  line: { color: colors.text2, textAlign: 'center' },
});
