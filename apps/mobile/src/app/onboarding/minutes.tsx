import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api } from '@/auth/boot';
import { Text } from '@/components/app-text';
import { QuestionScreen } from '@/components/question-screen';
import { useT, type TextKey } from '@/i18n';
import { Kai } from '@/kai/kai';
import { setReminderMinutes } from '@/notifications/sync';
import { profileBody, stepFor } from '@/onboarding/flow';
import { getAnswers, setAnswers } from '@/onboarding/store';
import { saveSpeechLanguage } from '@/review/speech-language';
import { colors, space, type } from '@/theme/theme';

type Minutes = 2 | 3 | 4;
// b20-practice-minutes (Hamid, 2026-12-12): a daily MINIMUM, asked down from 4. Every page looks the same; page 3
// (2 minutes) has no way to say no, and there is no 1-minute goal.
const PAGES: Record<Minutes, { heading: TextKey; line: TextKey; yes: TextKey; no?: TextKey }> = {
  4: { heading: 'onboarding.minutes.four.title', line: 'onboarding.minutes.four.line', yes: 'onboarding.minutes.four.yes', no: 'onboarding.minutes.four.no' },
  3: { heading: 'onboarding.minutes.three.title', line: 'onboarding.minutes.three.line', yes: 'onboarding.minutes.three.yes', no: 'onboarding.minutes.three.no' },
  2: { heading: 'onboarding.minutes.two.title', line: 'onboarding.minutes.two.line', yes: 'onboarding.minutes.two.yes' },
};
const minutesOf = (n: string | undefined): Minutes => (n === '3' ? 3 : n === '2' ? 2 : 4);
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

// O9 (b20): "Can you practice at least 4 minutes a day?" (`?n=3`, `?n=2` for the next pages). Yes saves the whole
// profile with the minutes, then the Kai chat starts.
export default function MinutesScreen() {
  const t = useT();
  const router = useRouter();
  const minutes = minutesOf(useLocalSearchParams<{ n?: string }>().n);
  const page = PAGES[minutes];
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
  const no = page.no;

  return (
    <QuestionScreen
      step={stepFor('minutes')}
      message={failed ? t('onboarding.minutes.saveFailed') : undefined}
      button={{ label: t(page.yes), disabled: saving, onPress: () => void save() }}
      link={no ? { label: t(no), onPress: () => router.push({ pathname: '/onboarding/minutes', params: { n: String(minutes - 1) } }) } : undefined}>
      <View style={styles.content}>
        {/* "Missing from 2.2" item 4: Hamid's picture comes later; Kai saying hello stands in. */}
        <View testID="minutes-picture" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.picture}>
          <Kai state="greeting" size={KAI} />
        </View>
        <Text accessibilityRole="header" style={[type.title, styles.title]}>
          {t(page.heading)}
        </Text>
        <Text style={[type.body, styles.line]}>{t(page.line)}</Text>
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
