import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { PostHog } from 'posthog-react-native';
import { Platform } from 'react-native';

import { POSTHOG } from '@/config/analytics';
import { currentUpdate, reportUpdates } from '@/updates/ota';
import { backend } from '@/config/backend';

import { loadTeamPhone } from './team';
import { analyticsOn, setClient, setPerson, track } from './index';
import { watchAppState, watchEndCards, watchErrors, watchRound } from './watch';

// Starts analytics once, when the app starts (the root layout calls it). In Jest, in a dev build and on a local server
// it does nothing (`analyticsOn`). It never throws: an app without analytics is still the app.
// PostHog keeps its queue in a file on the phone (expo-file-system) and sends in the background, so no call waits.
let started = false;
export function startAnalytics() {
  if (started) return;
  started = true;
  // Expo puts an EXPO_PUBLIC_* value into the app only when it is written out in full like this.
  const on = analyticsOn({ dev: __DEV__, jest: !!process.env.JEST_WORKER_ID, cloud: backend.name === 'cloud', flag: process.env.EXPO_PUBLIC_ANALYTICS });
  const web = Platform.OS === 'web';
  if (!on || (web && typeof window === 'undefined')) return; // no window while a web page is pre-rendered
  try {
    const posthog = new PostHog(POSTHOG.key, posthogOptions(web, currentUpdate()?.update_channel));
    setClient({
      capture: (event, props) => void posthog.capture(event, props),
      identify: (userId, props) => void posthog.identify(userId, props),
      reset: () => void posthog.reset(),
    });
    setPerson({ platform: Platform.OS, app_version: Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? null, app_build: Application.nativeBuildVersion ?? null });
    void loadTeamPhone(); // a phone of our own team stays out of the charts
    track('app_opened');
    reportUpdates(); // which over-the-air update runs, and when a new one is ready (docs/ota-updates.md)
    watchAppState();
    watchRound();
    watchEndCards();
    watchErrors(() => void posthog.flush().catch(() => {}));
  } catch {
    setClient(null);
  }
}

// What PostHog is started with. `channel` is the build's update channel (`preview`, `production` or none).
export function posthogOptions(web: boolean, channel: string | null | undefined) {
  return {
    host: POSTHOG.host,
    captureAppLifecycleEvents: false, // our own `app_opened`, `app_foregrounded`, `app_backgrounded`
    preloadFeatureFlags: false, // no feature flags and no surveys: events only
    disableSurveys: true,
    ...replayOptions(!recordsScreen(web, channel)),
    // A browser has no file system: the id and the queue are kept in localStorage.
    ...(web ? { customStorage: { getItem: (key: string) => window.localStorage.getItem(key), setItem: (key: string, value: string) => window.localStorage.setItem(key, value), removeItem: (key: string) => window.localStorage.removeItem(key) } } : {}),
  };
}

// Screen recording (PostHog "session replay", Hamid 2026-12-11; openspec b19-session-replay). Phone only: the web app
// has no native plugin (`@posthog/react-native-plugin`). The PostHog project decides how many sessions are kept.
// Nothing is hidden (Hamid, 2026-12-14: "don't hide anything"): text boxes, chat bubbles, texts and pictures all show.
// (Until then the iPhone hid every text, because its text-box setting also caught React Native's plain text.)
// No console logs and no network calls are recorded. Up to 2 pictures a second (Hamid, 2026-12-17: "smoother").
// The store version does not record (Hamid, 2026-12-15): only a build on the `preview` update channel does (TestFlight,
// and the APK on lockwords.io). A build with any other channel, or none, never records.
export function recordsScreen(web: boolean, channel: string | null | undefined): boolean {
  return !web && channel === 'preview';
}

export function replayOptions(off: boolean) {
  if (off) return {};
  return {
    enableSessionReplay: true,
    sessionReplayConfig: {
      maskAllTextInputs: false,
      maskAllImages: false,
      maskAllSandboxedViews: false,
      captureLog: false,
      captureNetworkTelemetry: false,
      throttleDelayMs: 500, // up to 2 pictures a second, for smoother videos (Hamid, 2026-12-17). PostHog's default is 1.
    },
  } as const;
}
