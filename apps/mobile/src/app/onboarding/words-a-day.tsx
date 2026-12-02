import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api } from '@/auth/boot';
import { Text } from '@/components/app-text';
import { LevelMark, OptionBox } from '@/components/option-box';
import { QuestionScreen } from '@/components/question-screen';
import { useT, type TextKey } from '@/i18n';
import { profileBody, stepFor } from '@/onboarding/flow';
import { getAnswers, setAnswers } from '@/onboarding/store';
import { saveSpeechLanguage } from '@/review/speech-language';
import { colors, space, type } from '@/theme/theme';

type Pace = '5' | '10' | '15';
// The marks of Figma O9: no square, one, two.
const PACES: { value: Pace; note: TextKey; mark: 0 | 1 | 2 }[] = [
  { value: '5', note: 'onboarding.wordsADay.easy', mark: 0 },
  { value: '10', note: 'onboarding.wordsADay.steady', mark: 1 },
  { value: '15', note: 'onboarding.wordsADay.fast', mark: 2 },
];

// O9 How many new words a day? Continue saves the whole profile, then the Kai chat starts.
export default function WordsADayScreen() {
  const t = useT();
  const router = useRouter();
  const [pace, setPace] = useState<Pace>(String(getAnswers().wordsPerDay) as Pace);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async () => {
    setAnswers({ wordsPerDay: Number(pace) as 5 | 10 | 15 });
    setSaving(true);
    setFailed(false);
    try {
      await api.saveProfile(profileBody(getAnswers()));
      await saveSpeechLanguage(getAnswers().learning?.code ?? null);
      router.push('/onboarding/kai'); // onboarding is marked finished when the first round opens
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <QuestionScreen step={stepFor('words-a-day')} title={t('onboarding.wordsADay.title')} message={failed ? t('onboarding.wordsADay.saveFailed') : undefined} button={{ label: t('common.continue'), disabled: saving, onPress: () => void save() }}>
      <View style={styles.content}>
        <OptionBox<Pace> value={pace} onChange={setPace} options={PACES.map((p) => ({ value: p.value, label: t('common.words', { count: Number(p.value) }), description: t(p.note), leading: <LevelMark n={p.mark} /> }))} />
        <Text style={[type.caption, styles.note]}>{t('onboarding.wordsADay.note')}</Text>
      </View>
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[16] },
  note: { color: colors.muted },
});
