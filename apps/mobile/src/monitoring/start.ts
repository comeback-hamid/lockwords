import { Platform } from 'react-native';

import { backend } from '@/config/backend';
import { SENTRY } from '@/config/monitoring';
import { currentUpdate } from '@/updates/ota';

import { monitoring, monitoringOn } from './index';

// Starts crash reports once, when the app starts (the root layout calls it, next to `startAnalytics`).
let started = false;
export function startMonitoring() {
  if (started) return;
  started = true;
  const on = monitoringOn({ dev: __DEV__, jest: !!process.env.JEST_WORKER_ID, cloud: backend.name === 'cloud', platform: Platform.OS, dsn: SENTRY.dsn });
  if (on) monitoring.start(SENTRY.dsn, currentUpdate()?.update_channel);
}
