import * as Sentry from '@sentry/react-native';

import { withoutIds } from '@/analytics/clean';

import { scrubEvent } from './scrub';

// Crash reports (Sentry), for the iPhone app first (openspec sentry-and-ai-error-logs). Like analytics: one switch,
// off in Jest, in a dev build, on a local server and with no key; it never throws, because an app that cannot report
// is still the app. The key is in src/config/monitoring.ts.
export type SentryLike = { init(options: Sentry.ReactNativeOptions): void; setTag(key: string, value: string): void };

export function monitoringOn(w: { dev: boolean; jest: boolean; cloud: boolean; platform: string; dsn: string }): boolean {
  return !!w.dsn && !w.dev && !w.jest && w.cloud && w.platform === 'ios';
}

// Nothing is collected by itself: no person, no taps, no screenshots, no network calls. `scrubEvent` cleans each report.
export function sentryOptions(dsn: string, channel: string | null | undefined): Sentry.ReactNativeOptions {
  return {
    dsn,
    environment: channel ?? 'production', // `preview` = TestFlight and the APK on lockwords.io; `production` = the store
    sendDefaultPii: false,
    maxBreadcrumbs: 0,
    beforeBreadcrumb: () => null,
    attachScreenshot: false,
    attachViewHierarchy: false,
    enableCaptureFailedRequests: false,
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
  };
}

export function createMonitoring(sentry: SentryLike) {
  let on = false;
  return {
    start(dsn: string, channel: string | null | undefined) {
      if (on || !dsn) return;
      try {
        sentry.init(sentryOptions(dsn, channel));
        on = true;
      } catch {
        on = false;
      }
    },
    // The screen the learner is on, as a tag of every later report ("/deck/:id", never the id).
    setScreen(route: string) {
      if (!on) return;
      try {
        sentry.setTag('screen', withoutIds(route));
      } catch {
        // a tag that could not be set is lost; the app goes on
      }
    },
  };
}

export const monitoring = createMonitoring(Sentry);
