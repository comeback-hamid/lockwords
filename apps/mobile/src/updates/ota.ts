import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

import { setPerson, track } from '@/analytics';

// Over-the-air updates (EAS Update; docs/ota-updates.md, openspec ota-updates).
// The native side does the work by itself (`app.json` `updates`): at every cold start it asks the server for a newer
// update of this build's runtime, keeps the start fast (`fallbackToCacheTimeout: 0`), downloads in the background, and
// uses the new code at the NEXT cold start. The app never reloads itself in the middle of a session: nothing here
// calls `reloadAsync`. This file only says which update is running and when a new one is ready, for analytics.

export type UpdatesApi = Pick<typeof Updates, 'isEnabled' | 'updateId' | 'channel' | 'isEmbeddedLaunch' | 'latestContext' | 'addUpdatesStateChangeListener'>;

export type UpdateInfo = {
  update_id: string | null;
  update_channel: string | null;
  update_embedded: boolean; // true = the code built into the app, no update downloaded yet
};

// Off in a dev build (code comes from Metro), in Jest (a stand-in) and on the web (no updates there).
const off = (api: UpdatesApi, os: string) => os === 'web' || !api.isEnabled;

export function currentUpdate(api: UpdatesApi = Updates, os: string = Platform.OS): UpdateInfo | null {
  if (off(api, os)) return null;
  return { update_id: api.updateId ?? null, update_channel: api.channel ?? null, update_embedded: !!api.isEmbeddedLaunch };
}

// Calls `onReady(updateId)` once for each new update that finished downloading while the app runs (or before this
// was called). The update is used at the next cold start.
export function watchUpdates(onReady: (updateId: string) => void, api: UpdatesApi = Updates, os: string = Platform.OS): void {
  if (off(api, os)) return;
  const told = new Set<string>();
  const look = (context: { isUpdatePending?: boolean; downloadedUpdate?: { updateId?: string } } | undefined) => {
    const id = context?.isUpdatePending ? context.downloadedUpdate?.updateId : undefined;
    if (!id || told.has(id)) return;
    told.add(id);
    onReady(id);
  };
  try {
    look(api.latestContext);
    api.addUpdatesStateChangeListener((event) => look(event.context));
  } catch {
    // No updates module: nothing to report. The app goes on.
  }
}

// Analytics (docs/events.md): the person gets the running update and its channel; a new update that finished
// downloading sends `app_update_downloaded`. Called once by `startAnalytics`.
export function reportUpdates(api: UpdatesApi = Updates, os: string = Platform.OS): void {
  const now = currentUpdate(api, os);
  if (!now) return;
  setPerson(now);
  watchUpdates((id) => track('app_update_downloaded', { update_id: id }), api, os);
}
