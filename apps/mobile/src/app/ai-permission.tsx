import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { QuestionScreen } from '@/components/question-screen';
import { useRowSide } from '@/components/row-side';
import { openPage, PRIVACY_URL, TERMS_URL } from '@/config/legal';
import { useT, type TextKey } from '@/i18n';
import { Kai } from '@/kai/kai';
import { agreeToAi } from '@/onboarding/ai-permission';
import { isOnboardingFinished } from '@/onboarding/finished';
import { stepFor } from '@/onboarding/flow';
import { colors, layout, radius, space, type } from '@/theme/theme';

const KAI = 128;
const ROWS: { icon: IconName; text: TextKey }[] = [
  { icon: 'sparkle', text: 'aiPermission.messages' },
  { icon: 'mic', text: 'aiPermission.voice' },
  { icon: 'lock', text: 'aiPermission.notSold' },
];

// "Kai uses AI" (Hamid, 2026-12-15): who gets what the learner writes and says, and a clear yes before anything is sent.
// In onboarding it comes after "Would you pay", before the promise (the first page that saves something). A learner who
// finished onboarding without it (an older install, a login on a new phone) gets it when the tabs open, with no way round.
export default function AiPermissionScreen() {
  const t = useT();
  const router = useRouter();
  const side = useRowSide();
  const [finished] = useState(isOnboardingFinished);
  const agree = () => {
    void agreeToAi();
    if (finished) router.replace('/');
    else router.push('/onboarding/minutes');
  };
  return (
    <QuestionScreen step={finished ? undefined : stepFor('ai-permission')} back={!finished} button={{ label: t('aiPermission.agree'), onPress: agree }}>
      <View testID="ai-permission" style={styles.content}>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Kai state="greeting" size={KAI} />
        </View>
        <Text accessibilityRole="header" style={[type.title, styles.title]}>
          {t('aiPermission.title')}
        </Text>
        <View style={styles.card}>
          {ROWS.map((row) => (
            <View key={row.text} style={[styles.row, side.row]}>
              <Icon name={row.icon} size={24} color={colors.greenText} />
              <Text style={[type.body, styles.text, side.text]}>{t(row.text)}</Text>
            </View>
          ))}
        </View>
        <View style={styles.links}>
          <PageLink label={t('legal.privacy')} url={PRIVACY_URL} />
          <PageLink label={t('legal.terms')} url={TERMS_URL} />
        </View>
      </View>
    </QuestionScreen>
  );
}

function PageLink({ label, url }: { label: string; url: string }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={() => openPage(url)} style={styles.link}>
      <Text style={[type.smallStrong, styles.linkText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[16], alignItems: 'center' },
  title: { color: colors.text, textAlign: 'center' },
  card: { alignSelf: 'stretch', gap: space[16], padding: space[16], backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.control },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12] },
  text: { flex: 1, color: colors.text },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space[24] },
  link: { minHeight: layout.minTapTarget, justifyContent: 'center' },
  linkText: { color: colors.greenText },
});
