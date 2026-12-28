import { startAccess } from '@/access/access';
import { useFonts } from 'expo-font';
import * as Linking from 'expo-linking';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { LogBox, Platform } from 'react-native';

import { track } from '@/analytics';
import { startAnalytics } from '@/analytics/start';
import { setTeamPhone, teamFromUrl } from '@/analytics/team';
import { useAnalytics } from '@/analytics/watch';
import { api, bootSession } from '@/auth/boot';
import { SaveAskPopup } from '@/auth/save-ask-popup';
import { clearOnFreshInstall } from '@/auth/session-storage';
import { KAI_STILL_FOR_TESTS } from '@/kai/still-for-tests';
import { loadAiPage, loadAiPermission, useAiPermission } from '@/onboarding/ai-permission';
import { isOnboardingFinished, loadOnboardingFinished, useOnboardingFinished } from '@/onboarding/finished';
import { resumeOnStart } from '@/onboarding/resume';
import { startMonitoring } from '@/monitoring/start';
import { startPurchases } from '@/paywall/start';
import { startReminders } from '@/notifications/sync';
import { installPageStyle } from '@/platform/page-style';
import { PracticeActivity } from '@/practice/activity';
import { loadAppLanguage, syncAppLanguage, useOnboardingLanguage } from '@/i18n/app-language';
import { WebFrame } from '@/platform/web-frame';
import { useFollowPhoneScheme } from '@/theme/follow-phone';
import { fonts } from '@/theme/fonts';
import { scheme } from '@/theme/theme';
import { startWidgetSync } from '@/widgets/sync';
import { firstFromUrl, tapped } from '@/widgets/tapped';

SplashScreen.preventAutoHideAsync();
// A harmless React Native notice in the dev build (an animation with a listener runs on the native side). Its yellow
// banner sat over the intro's Next button and took the first tap of every test run (found 2026-12-02).
// The same for expo-router's own notice that it read isFocused() while drawing the root screen (no call of ours): with
// no debugger open its banner covered the word test's "I don't know any of these" (found 2026-12-09). And Expo's notice
// that live reload lost its link to the dev server: the app runs on, and the banner covered the word test again.
LogBox.ignoreLogs(['Sending `onAnimatedValueUpdate` with no listeners registered', 'navigation.isFocused() was called while rendering', 'Cannot connect to Expo CLI']);
// The Maestro flows: no yellow banner at all. It lies over the tab bar and took the tap meant for a tab (found 2026-12-27).
if (KAI_STILL_FOR_TESTS) LogBox.ignoreAllLogs();
installPageStyle(); // the browser only
startAnalytics(); // release builds only; nothing in a dev build or in tests (src/analytics, docs/events.md)
startMonitoring(); // crash reports: iPhone release builds with a Sentry key only (src/monitoring)

export default function RootLayout() {
  const [loaded, error] = useFonts(fonts);
  // On a font error we still open the app (system font) instead of a stuck splash screen.
  // Web is server-rendered: waiting here would break hydration, and the browser swaps fonts in by itself.
  const onboarded = useOnboardingFinished();
  // A learner who finished onboarding and never said yes to the AI page: the splash stays until we know if the page shows.
  const aiAgreed = useAiPermission();
  const onboardingKnown = onboarded !== null && !(onboarded && aiAgreed === null);
  useFollowPhoneScheme(scheme); // light or dark, as the phone; a change starts the app again in the new colors
  useOnboardingLanguage(); // the app switches to the learner's own language as soon as onboarding knows it (A0, A1)
  useAnalytics(); // one `screen` event per route, and the onboarding steps
  const ready = (Platform.OS === 'web' || loaded || error !== null) && onboardingKnown;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  useEffect(() => {
    // Order matters: clear a deleted install's keychain first, then read the onboarding flag, then sign in.
    clearOnFreshInstall()
      .catch(() => {})
      .then(loadAppLanguage) // the language the app was in last time, before the first screen is drawn
      .then(() => void loadAiPage()) // does the server want the page "Kai uses AI"? Not waited for
      .then(loadAiPermission) // before the flag below: the tabs open only when both are known
      .then(loadOnboardingFinished)
      .then(bootSession) // silent guest sign-in; the screens never wait for it
      // Closed while the plan was being made: back to "Making your plan", not the start of onboarding (code review A6).
      .then(() => resumeOnStart(isOnboardingFinished(), api, (name) => router.replace({ pathname: '/onboarding/kai', params: { resume: '1', name } })).catch(() => {}))
      .then(() => void (isOnboardingFinished() && syncAppLanguage(api.fetchProfile))) // the profile's app language, if it changed elsewhere
      .then(() => (stopWidgetSync = startWidgetSync())) // the widget gets its hard words when the app opens or comes back
      .then(() => (stopReminders = startReminders())) // the daily word reminder: the next 7 days are scheduled again
      .then(() => (stopPurchases = startPurchases())) // paywall-v3: the store knows the learner by our user id
      .then(() => (stopAccess = startAccess())); // free-limits: the plan and limits, read again whenever the app comes back
    let stopWidgetSync = () => {};
    let stopReminders = () => {};
    let stopAccess = () => {};
    let stopPurchases = () => {};
    return () => (stopWidgetSync(), stopReminders(), stopAccess(), stopPurchases());
  }, []);

  // A tap on the widget opens `lockwords://review?first=<id>`: the router shows the Review tab, and the tab reads the id.
  useEffect(() => {
    const note = (url: string | null) => {
      const team = teamFromUrl(url);
      if (team !== null) void setTeamPhone(team);
      const first = firstFromUrl(url);
      if (first) tapped.set(first);
      if (first) track('widget_tapped');
    };
    void Linking.getInitialURL().then(note, () => {});
    const sub = Linking.addEventListener('url', (e) => note(e.url));
    return () => sub.remove();
  }, []);

  if (!ready) return null;
  // The practice clock counts on every screen while the learner is active, once onboarding is done (Hamid, 2026-12-13).
  const stack = (
    <PracticeActivity on={onboarded === true}>
      <Stack screenOptions={{ headerShown: false, statusBarStyle: scheme === 'dark' ? 'light' : 'dark' }}>
        {/* The tabs are the bottom of the app. With the iOS swipe-back on, a swipe to the right from the screen edge
            (the Easy swipe on a review card) left the tabs for whatever screen was open before them. */}
        <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
        <Stack.Screen name="paywall" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
      </Stack>
      {/* A guest is asked to log in: after a purchase, and once a day from the 2nd practice day (docs/product.md 8). */}
      {onboarded === true ? <SaveAskPopup /> : null}
    </PracticeActivity>
  );
  // Android draws the app under the status bar and picks its icon color by itself: ask for the one that reads on our page.
  if (Platform.OS !== 'web')
    return (
      <>
        {stack}
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      </>
    );
  // In a browser the page lays the app out for the window (phone, tablet, desktop): `WebFrame`.
  return <WebFrame>{stack}</WebFrame>;
}
