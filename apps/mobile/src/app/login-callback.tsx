import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { loginDeps, trackResult } from '@/auth/login-deps';
import { finishRedirect, readPending } from '@/auth/redirect';
import { useSwitchQuestion } from '@/auth/switch-question';
import { colors } from '@/theme/theme';

// Back from Supabase's log in page (the web app; Apple on Android): src/auth/redirect.ts finishes the login. On Android
// the in-app browser already handed the address over, so this page only goes on.
export default function LoginCallbackScreen() {
  const router = useRouter();
  const { confirm, popup } = useSwitchQuestion();
  useEffect(() => {
    let live = true;
    void (async () => {
      const pending = await readPending();
      if (Platform.OS !== 'web' || !pending) return live && router.replace('/');
      const r = await finishRedirect(window.location.href, loginDeps(confirm));
      trackResult(pending.provider, r);
      if (!live) return;
      if (r.ok && r.kind === 'switched') return router.replace('/');
      router.replace(pending.from === 'welcome' ? '/' : pending.from === 'profile' ? '/profile' : '/');
    })();
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View style={styles.root}>
      <ActivityIndicator color={colors.button} />
      {popup}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.canvas } });
