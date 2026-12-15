import { expect, test } from 'vitest';

import { appSettings, showAiPermission } from '../../src/routes/app-settings.js';
import { createApp } from '../../src/app.js';

// AI_PERMISSION_PAGE (Hamid, 2026-12-15): shows or hides the app's page "Kai uses AI" with no new app.
test('the page "Kai uses AI" shows unless the setting says off', async () => {
  for (const [setting, aiPermission] of [[undefined, true], ['', true], ['on', true], ['maybe', true], ['off', false], [' OFF ', false]] as const) {
    const res = await appSettings({ showAiPermission: showAiPermission(setting) }).request('/');
    expect([setting, res.status, await res.json()]).toEqual([setting, 200, { aiPermission }]);
  }
});

test('the app reads it with no login, and no copy is kept on the way', async () => {
  const res = await createApp().request('/app-settings');
  expect([res.status, await res.json(), res.headers.get('Cache-Control')]).toEqual([200, { aiPermission: true }, 'no-store']);
});
