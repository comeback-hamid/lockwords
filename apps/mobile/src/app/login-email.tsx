import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { track } from '@/analytics';
import { sendEmailCode, verifyEmailCode, type FailReason } from '@/auth/login';
import { loginDeps, trackResult } from '@/auth/login-deps';
import { useSwitchQuestion } from '@/auth/switch-question';
import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { avoidKeyboard } from '@/components/chat/keyboard';
import { Icon } from '@/components/icon';
import { useT, type TextKey } from '@/i18n';
import { colors, layout, radius, space, type } from '@/theme/theme';

// Log in with an email code (Figma V3 P3e and P3f): the email, then the 6-digit code from the mail. No password.
// The rules (link to this guest, or switch to the account the email has): src/auth/login.ts.
const CODE = 6;
const ERRORS: Record<FailReason, TextKey | null> = { cancelled: null, network: 'login.error.network', code_wrong: 'login.error.codeWrong', too_many: 'login.error.tooMany', email_bad: 'login.error.emailBad', not_ready: 'login.error.other', other: 'login.error.other' };
export const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

export default function LoginEmailScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { confirm, popup } = useSwitchQuestion();
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<{ mode: 'link' | 'signin' } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TextKey | null>(null);
  const [sentAgain, setSentAgain] = useState(false);
  const codeBox = useRef<ComponentRef<typeof TextInput>>(null);
  const deps = loginDeps(confirm);
  const back = () => (step ? (setStep(null), setCode(''), setError(null)) : router.canGoBack() ? router.back() : router.replace('/profile'));
  const say = (reason: FailReason) => setError(ERRORS[reason]);

  async function send(again = false) {
    if (busy || !looksLikeEmail(email)) return;
    if (!again) track('login_started', { method: 'email' });
    setBusy(true);
    setError(null);
    const r = await sendEmailCode(email.trim(), deps);
    setBusy(false);
    if (!r.ok) {
      if (r.reason !== 'cancelled') say(r.reason);
      if (!again) track('login_failed', { method: 'email', reason: r.reason });
      return;
    }
    setStep({ mode: r.mode });
    setSentAgain(again);
    setCode('');
  }

  async function verify(value: string) {
    if (busy || !step || value.length !== CODE) return;
    setBusy(true);
    setError(null);
    const r = await verifyEmailCode(email.trim(), value, step.mode, deps);
    setBusy(false);
    trackResult('email', r);
    if (r.ok) {
      // A saved account opens its plan. A new login goes back to the log in page's own caller.
      if (r.kind === 'switched') return router.replace('/');
      return router.dismiss(2); // the email page and the log in page
    }
    setCode('');
    say(r.reason);
  }

  useEffect(() => {
    if (step) setTimeout(() => codeBox.current?.focus(), 50);
  }, [step]);

  return (
    <KeyboardAvoidingView behavior={avoidKeyboard()} style={[styles.root, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, space[16]) }]}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={back} style={styles.back}>
          <Icon name="back" size={24} color={colors.button} />
        </Pressable>
      </View>
      <View style={styles.body}>
        <Text accessibilityRole="header" style={[type.title, styles.ink, styles.center]}>
          {t(step ? 'login.codePage.title' : 'login.emailPage.title')}
        </Text>
        <Text style={[type.body, styles.muted, styles.center]}>{step ? t('login.codePage.line', { email: email.trim() }) : t('login.emailPage.line')}</Text>
        {!step ? (
          <TextInput
            testID="login-email-input"
            accessibilityLabel={t('login.emailPage.title')}
            value={email}
            onChangeText={(v) => (setEmail(v), setError(null))}
            placeholder={t('login.emailPage.placeholder')}
            placeholderTextColor={colors.muted}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={() => void send()}
            selectionColor={colors.button}
            style={[type.body, styles.field]}
          />
        ) : (
          <Pressable accessible={false} onPress={() => codeBox.current?.focus()} style={styles.code}>
            {Array.from({ length: CODE }, (_, i) => (
              <View key={i} style={[styles.digit, i === code.length && styles.digitOn]}>
                <Text style={[type.heading, styles.ink]}>{code[i] ?? ''}</Text>
              </View>
            ))}
            {/* One hidden box takes the typing (and the code the phone offers from the mail); the six boxes show it. */}
            <TextInput
              ref={codeBox}
              testID="login-code-input"
              accessibilityLabel={t('login.codePage.title')}
              value={code}
              onChangeText={(v) => {
                const digits = v.replace(/\D/g, '').slice(0, CODE);
                setCode(digits);
                setError(null);
                if (digits.length === CODE) void verify(digits);
              }}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={CODE}
              caretHidden
              style={styles.hidden}
            />
          </Pressable>
        )}
        {busy ? <ActivityIndicator color={colors.button} /> : null}
        {error ? (
          <Text accessibilityRole="alert" style={[type.callout, styles.danger, styles.center]}>
            {t(error)}
          </Text>
        ) : sentAgain && step ? (
          <Text style={[type.callout, styles.muted, styles.center]}>{t('login.codePage.sentAgain')}</Text>
        ) : null}
        {!step ? (
          <ButtonPrimary testID="login-email-send" label={t('login.emailPage.send')} disabled={busy || !looksLikeEmail(email)} onPress={() => void send()} />
        ) : (
          <>
            <ButtonPrimary testID="login-code-go" label={t('login.codePage.go')} disabled={busy || code.length !== CODE} onPress={() => void verify(code)} />
            <Pressable accessibilityRole="button" accessibilityLabel={t('login.codePage.again')} onPress={() => void send(true)} style={styles.again}>
              <Text style={[type.small, styles.muted, styles.underline]}>{t('login.codePage.again')}</Text>
            </Pressable>
          </>
        )}
      </View>
      {popup}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  topBar: { height: 44, paddingLeft: 2, flexDirection: 'row', alignItems: 'center' },
  back: { width: layout.minTapTarget, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: space[24], paddingTop: space[32], gap: space[16] },
  center: { textAlign: 'center' },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  danger: { color: colors.hard },
  field: { height: layout.buttonHeight, borderRadius: radius.control, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: space[16], color: colors.text },
  code: { flexDirection: 'row', justifyContent: 'space-between' },
  digit: { width: 50, height: layout.buttonHeight, borderRadius: radius.control, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  digitOn: { borderColor: colors.button, borderWidth: 2 },
  hidden: { position: 'absolute', opacity: 0, width: 1, height: 1 },
  again: { minHeight: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
});
