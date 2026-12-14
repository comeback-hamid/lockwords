import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { track } from '@/analytics';
import { api } from '@/auth/boot';
import { Text } from '@/components/app-text';
import { closeKeyboard, useScrollToEndOnKeyboard } from '@/components/chat/keyboard';
import { directionStyle } from '@/components/chat/direction';
import { QuestionScreen } from '@/components/question-screen';
import { useLanguage, useT } from '@/i18n';
import { languageNameIn } from '@/i18n/language-names';
import { Kai } from '@/kai/kai';
import { setReminderMinutes } from '@/notifications/sync';
import { profileBody, stepFor } from '@/onboarding/flow';
import { cleanName, NAME_MAX } from '@/onboarding/kai-questions';
import { getAnswers, setAnswers } from '@/onboarding/store';
import { saveSpeechLanguage } from '@/review/speech-language';
import { fontFor } from '@/theme/script-font';
import { colors, goalType, radius, space, type } from '@/theme/theme';

// b20-practice-minutes; Hamid, 2026-12-13: onboarding asks for 2 minutes a day, one page (it asked 4, then 3, then 2).
// The learner can raise it in Profile (2, 3 or 4).
const MINUTES = 2;
const KAI = 152;
const LINE_WIDTH = 220; // Figma O9c: the line the name is signed on

// faster-plan part 2 (Hamid, 2026-12-12): the server starts the plan's skeleton from the saved profile while the
// learner answers Kai. Fire and forget: never awaited, no error shown, nothing stops if it fails.
function askForDraft() {
  try {
    void api.draftPlan().catch(() => undefined);
  } catch {
    // an api with no draftPlan: the plan is made the old way
  }
}

// O9 (Hamid, 2026-12-14; Figma V3 O9c 6148:3644 empty, O9d 6148:3749 signed): the 2-minute promise. The learner signs
// "I will practice English for at least 2 minutes every day." with their name. "I promise" saves the whole profile with
// the minutes, then the name (the learner's name: Kai's chat does not ask for it again), then the Kai chat starts.
export default function MinutesScreen() {
  const t = useT();
  const app = useLanguage();
  const router = useRouter();
  const minutes = MINUTES;
  const learning = getAnswers().learning;
  const [name, setName] = useState(getAnswers().name);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const signed = cleanName(name);
  // The card is the page's last part: with the keyboard open the page scrolls to its end, so the name stays in view
  // above the button on a small phone.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToEndOnKeyboard(scroll);
  useEffect(() => track('promise_shown'), []); // analytics; signing it is the onboarding step "promise" (src/analytics/watch.ts)

  const save = async () => {
    if (!signed || saving) return;
    closeKeyboard();
    setAnswers({ dailyMinutes: minutes, name: signed });
    setSaving(true);
    setFailed(false);
    try {
      await api.saveProfile(profileBody(getAnswers()));
      await api.saveChat({ name: signed }); // as the chat saved it: Profile, "Great job, NAME!" and Kai read it from there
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
      scroll={{ ref: scroll }}
      message={failed ? t('onboarding.minutes.saveFailed') : undefined}
      button={{ label: t('onboarding.promise.button'), disabled: saving || !signed, onPress: () => void save() }}>
      <View style={styles.content}>
        <View testID="minutes-picture" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.picture}>
          <Kai state="greeting" size={KAI} />
        </View>
        <Text accessibilityRole="header" style={[type.title, styles.title]}>
          {t('onboarding.promise.title')}
        </Text>
        <Text style={[type.body, styles.line]}>{t('onboarding.promise.line')}</Text>
        <View testID="promise-card" style={styles.card}>
          <Text style={[type.label, styles.label]}>{t('onboarding.promise.label').toUpperCase()}</Text>
          <Text style={[type.hand, styles.promise]}>{t('onboarding.promise.text', { language: learning ? languageNameIn(learning.code ?? learning.name, app) : '' })}</Text>
          <View style={styles.signature}>
            {/* The name is in the middle of the line in every script; a Persian or Arabic name is still written right to
                left, in its own font (the hand font has Latin letters only). */}
            <TextInput
              testID="promise-name"
              accessibilityLabel={t('onboarding.promise.name')}
              value={name}
              onChangeText={setName}
              placeholder={t('onboarding.promise.name')}
              placeholderTextColor={colors.muted}
              maxLength={NAME_MAX}
              autoCapitalize="words"
              autoCorrect={false}
              autoComplete="given-name"
              textContentType="givenName"
              returnKeyType="done"
              submitBehavior="blurAndSubmit"
              onSubmitEditing={closeKeyboard}
              selectionColor={colors.button}
              style={[goalType, styles.name, directionStyle(name), styles.centered, fontFor(name, type.headline)]}
            />
            <View style={[styles.rule, signed ? styles.ruleSigned : null]} />
            <Text style={[type.caption, styles.hint]}>{t(signed ? 'onboarding.promise.signed' : 'onboarding.promise.hint')}</Text>
          </View>
        </View>
      </View>
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[16], alignItems: 'center' },
  picture: { marginTop: space[8] },
  title: { color: colors.text, textAlign: 'center' },
  line: { color: colors.text2, textAlign: 'center' },
  // Figma: a paper sheet with a thin line, radius 16.
  card: { alignSelf: 'stretch', alignItems: 'center', gap: space[12], paddingVertical: space[24], paddingHorizontal: space[16], backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.control },
  label: { color: colors.muted, textAlign: 'center' },
  promise: { color: colors.text, textAlign: 'center' },
  signature: { width: LINE_WIDTH, maxWidth: '100%', alignItems: 'center' },
  name: { alignSelf: 'stretch', height: 48, lineHeight: undefined, paddingVertical: 0, color: colors.button },
  centered: { textAlign: 'center' },
  rule: { alignSelf: 'stretch', height: 1.5, backgroundColor: colors.text },
  ruleSigned: { backgroundColor: colors.button },
  hint: { color: colors.muted, textAlign: 'center', marginTop: space[4] },
});
