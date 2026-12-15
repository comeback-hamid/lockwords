import { Image } from 'expo-image';
import * as Router from 'expo-router';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { track } from '@/analytics';
import { loginWithProvider, type FailReason, type Method, type Result } from '@/auth/login';
import { googleReachable, loginDeps, trackResult } from '@/auth/login-deps';
import { startRedirect } from '@/auth/redirect';
import { useSwitchQuestion } from '@/auth/switch-question';
import { appleCredential, googleCredential } from '@/auth/ways/native';
import { Text } from '@/components/app-text';
import { loginSetup } from '@/config/login';
import { Icon } from '@/components/icon';
import { Kai, kaiSizeFor } from '@/kai/kai';
import { useT, type TextKey } from '@/i18n';
import { colors, layout, radius, sheetShadow, space, type } from '@/theme/theme';

const WAYS: { key: 'apple' | 'google' | 'email'; text: TextKey }[] = [
  { key: 'apple', text: 'login.apple' },
  { key: 'google', text: 'login.google' },
  { key: 'email', text: 'login.email' },
];

const ART = 260; // Figma P3: the square
const ART_CORNER = 32;
const KAI_P3 = kaiSizeFor(150); // Figma P3 "Kai / Hello", 138 × 150
const KAI_O0L = kaiSizeFor(160); // Figma O0-L "Kai / Idle", 148 × 160
const MARKS = { apple: require('../../assets/profile/apple.svg'), google: require('../../assets/profile/google.svg') };

// Log in has two Figma frames. From the welcome screen ("I already have an account", route `/welcome-back`): O0-L, a big idle
// Kai, "Welcome back", a dark Apple button. From Profile → Save your progress: P3, Kai says hello in a soft square, a
// green Apple button. Both: two lines and the three ways in.
// The three ways (openspec login-apple-google-email): Apple and Google open the phone's own sheet (iPhone; Google on
// Android) or Supabase's page (the web; Apple on Android); email opens /login-email. The rules: src/auth/login.ts.
// Where Apple is not set up yet (Android and the web, docs/tech-debt.md) its button is off and the footer says so.
export default function LoginScreen() {
  return <LoginView welcome={false} />;
}

// Where the page was opened from (`?from=`). Screen tests that stand in for the router have no params.
const useFrom: () => { from?: string } = Router.useLocalSearchParams ? () => Router.useLocalSearchParams<{ from?: string }>() : () => ({});
type From = 'welcome' | 'profile' | 'after_purchase' | 'daily_ask';
const ERRORS: Partial<Record<FailReason, TextKey>> = { network: 'login.error.network', too_many: 'login.error.tooMany', other: 'login.error.other', code_wrong: 'login.error.other', email_bad: 'login.error.other', not_ready: 'login.error.other' };
export const isReady = (key: Method, os: string = Platform.OS) => key !== 'apple' || os === 'ios' || loginSetup.appleOutsideIphone;
const viaPage = (key: Method, os: string = Platform.OS) => os === 'web' || (key === 'apple' && os === 'android');

export function LoginView({ welcome }: { welcome: boolean }) {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useFrom();
  const from: From = welcome ? 'welcome' : params.from === 'after_purchase' || params.from === 'daily_ask' ? params.from : 'profile';
  const [busy, setBusy] = useState<Method | null>(null);
  const [error, setError] = useState<TextKey | null>(null);
  const { confirm, popup } = useSwitchQuestion();
  useEffect(() => track('login_page_shown', { from }), [from]);
  const back = () => (router.canGoBack() ? router.back() : router.replace(welcome ? '/' : '/profile'));
  // Done: a saved account opens its plan; a new login goes back where the learner came from (onboarding goes on).
  const leave = (kind: 'linked' | 'switched') => (kind === 'switched' ? router.replace('/') : back());

  async function go(key: Method) {
    if (busy) return;
    if (key === 'email') return router.push({ pathname: '/login-email', params: { from } });
    track('login_started', { method: key });
    setBusy(key);
    setError(null);
    const deps = loginDeps(confirm);
    let r: Result;
    if (key === 'google' && !(await googleReachable())) r = { ok: false, reason: 'network' };
    else if (viaPage(key)) r = await startRedirect(key, from, deps);
    else r = await loginWithProvider(key, key === 'apple' ? appleCredential : googleCredential, deps);
    trackResult(key, r);
    setBusy(null);
    if (r.ok) return leave(r.kind);
    if (r.reason === 'cancelled') return;
    setError(key === 'google' && r.reason === 'network' ? 'login.error.google' : (ERRORS[r.reason] ?? 'login.error.other'));
  }

  const appleOff = !isReady('apple');
  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, space[16]) }]}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={back} style={styles.back}>
          <Icon name="back" size={24} color={welcome ? colors.text : colors.button} />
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
        <Text style={[type.body, welcome ? styles.text2 : styles.muted]}>{t(welcome ? 'login.welcomeLine' : 'login.line')}</Text>
      </View>
      <View style={styles.buttons}>
        {WAYS.map(({ key, text }) => {
          const off = (busy !== null && busy !== key) || !isReady(key);
          const onLight = key === 'apple' ? (welcome ? colors.canvas : colors.white) : colors.text;
          return (
            <Pressable
              key={key}
              testID={`login-${key}`}
              accessibilityRole="button"
              accessibilityLabel={t(text)}
              accessibilityState={{ disabled: off, busy: busy === key }}
              disabled={off}
              onPress={() => void go(key)}
              style={[styles.button, welcome ? styles.lined : styles.secondary, key === 'apple' && (welcome ? styles.appleDark : styles.appleGreen), off && styles.off]}>
              {busy === key ? (
                <ActivityIndicator color={onLight} />
              ) : (
                <>
                  {/* Figma O0-L: each way has its mark in front of the words. Figma P3 has no marks. */}
                  {!welcome ? null : key === 'email' ? <Icon name="mail" color={colors.text} /> : <Image testID={`login-mark-${key}`} source={MARKS[key]} style={styles.mark} contentFit="contain" tintColor={key === 'apple' ? colors.canvas : undefined} />}
                  <Text style={[type.button, key === 'apple' ? (welcome ? styles.onDark : styles.onGreen) : styles.ink]}>{t(text)}</Text>
                </>
              )}
            </Pressable>
          );
        })}
        {error ? (
          <Text accessibilityRole="alert" style={[type.caption, styles.danger, styles.centerText]}>
            {t(error)}
          </Text>
        ) : appleOff ? (
          <Text style={[type.caption, styles.muted, styles.centerText]}>{t('login.appleSoon')}</Text>
        ) : null}
      </View>
      {popup}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  topBar: { height: 44, paddingLeft: 2, flexDirection: 'row', alignItems: 'center' },
  back: { width: layout.minTapTarget, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[12], paddingHorizontal: layout.sideMargin },
  kaiAlone: { marginBottom: space[12] },
  art: { width: ART, height: ART, borderRadius: ART_CORNER, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginBottom: space[12] },
  buttons: { paddingHorizontal: space[24], gap: space[12] }, // Figma: 345 wide, 12 apart
  button: { height: layout.buttonHeight, borderRadius: radius.control, flexDirection: 'row', gap: space[8], alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  lined: { borderWidth: 1.5, borderColor: colors.line }, // Figma O0-L
  secondary: { ...sheetShadow }, // Figma P3: Button/Secondary, no line
  mark: { width: 20, height: 20 },
  // Sign in with Apple: ink on O0-L (light text on it; in dark mode ink is light, so the text is the page color),
  // forest green on P3.
  appleDark: { backgroundColor: colors.text, borderColor: colors.text },
  // Figma P3: Button/Primary, with its hard dark green edge at the bottom.
  appleGreen: { backgroundColor: colors.button, borderBottomWidth: 3, borderBottomColor: colors.buttonLift, shadowOpacity: 0, elevation: 0 },
  onDark: { color: colors.canvas },
  onGreen: { color: colors.white },
  ink: { color: colors.text },
  text2: { color: colors.text2 },
  muted: { color: colors.muted },
  centerText: { textAlign: 'center', paddingTop: space[4] },
  danger: { color: colors.hard },
  off: { opacity: 0.5 },
});
