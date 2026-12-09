import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { Kai, kaiSizeFor } from '@/kai/kai';
import { useT, type TextKey } from '@/i18n';
import { colors, layout, radius, space, type } from '@/theme/theme';

const WAYS: { key: 'apple' | 'google' | 'email'; text: TextKey }[] = [
  { key: 'apple', text: 'login.apple' },
  { key: 'google', text: 'login.google' },
  { key: 'email', text: 'login.email' },
];

const ART = 260; // Figma P3: the square
const KAI_P3 = kaiSizeFor(150); // Figma P3 "Kai / Hello", 138 × 150
const KAI_O0L = kaiSizeFor(160); // Figma O0-L "Kai / Idle", 148 × 160
const MARKS = { apple: require('../../assets/profile/apple.svg'), google: require('../../assets/profile/google.svg') };

// Log in has two Figma frames. From the welcome screen ("I already have an account", route `/welcome-back`): O0-L, a big idle
// Kai, "Welcome back", a dark Apple button. From Profile → Save your progress: P3, Kai says hello in a soft square, a
// green Apple button. Both: two lines and the three ways in.
// The three ways are not wired yet: signing in with Apple, Google or an email code needs the accounts set up first
// (docs/tech-debt.md). Until then a button says so and changes nothing.
export default function LoginScreen() {
  return <LoginView welcome={false} />;
}

export function LoginView({ welcome }: { welcome: boolean }) {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, space[16]) }]}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={back} style={styles.back}>
          <Icon name="back" size={24} color={colors.text} />
        </Pressable>
      </View>
      <View style={styles.middle}>
        {/* The V2 cloud picture is gone: Kai is the picture. */}
        <View testID="login-kai" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={welcome ? styles.kaiAlone : styles.art}>
          <Kai state={welcome ? 'idle' : 'greeting'} size={welcome ? KAI_O0L : KAI_P3} />
        </View>
        <Text accessibilityRole="header" style={[type.title, styles.ink]}>
          {t(welcome ? 'login.welcomeTitle' : 'login.title')}
        </Text>
        <Text style={[type.body, styles.text2]}>{t(welcome ? 'login.welcomeLine' : 'login.line')}</Text>
      </View>
      <View style={styles.buttons}>
        {WAYS.map(({ key, text }) => (
          <View key={key} accessible accessibilityRole="button" accessibilityLabel={t(text)} accessibilityState={{ disabled: true }} style={[styles.button, key === 'apple' && (welcome ? styles.appleDark : styles.appleGreen)]}>
            {/* Figma P3: each way has its mark in front of the words. */}
            {key === 'email' ? <Icon name="mail" color={colors.text} /> : <Image testID={`login-mark-${key}`} source={MARKS[key]} style={styles.mark} contentFit="contain" tintColor={key === 'apple' ? (welcome ? colors.canvas : colors.white) : undefined} />}
            <Text style={[type.button, key === 'apple' ? (welcome ? styles.onDark : styles.onGreen) : styles.ink]}>{t(text)}</Text>
          </View>
        ))}
        <Text style={[type.caption, styles.muted, styles.centerText]}>{t('login.soon')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  topBar: { height: 44, paddingLeft: 2, flexDirection: 'row', alignItems: 'center' },
  back: { width: layout.minTapTarget, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[12], paddingHorizontal: layout.sideMargin },
  kaiAlone: { marginBottom: space[12] },
  art: { width: ART, height: ART, borderRadius: radius.card, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginBottom: space[12] },
  buttons: { paddingHorizontal: layout.sideMargin, gap: space[8] },
  button: { height: layout.buttonHeight, borderRadius: radius.control, flexDirection: 'row', gap: space[8], alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  mark: { width: 20, height: 20 },
  // Sign in with Apple: ink on O0-L (light text on it; in dark mode ink is light, so the text is the page color),
  // forest green on P3.
  appleDark: { backgroundColor: colors.text, borderColor: colors.text },
  appleGreen: { backgroundColor: colors.button, borderColor: colors.button },
  onDark: { color: colors.canvas },
  onGreen: { color: colors.white },
  ink: { color: colors.text },
  text2: { color: colors.text2 },
  muted: { color: colors.muted },
  centerText: { textAlign: 'center', paddingTop: space[4] },
});
