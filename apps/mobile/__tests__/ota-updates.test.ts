// Over-the-air updates (openspec ota-updates, docs/ota-updates.md). New JavaScript reaches phones through EAS Update
// with no store build. These tests check the settings that keep an update off a phone it does not fit, the channel
// each build listens on, and what the app does with an update (download in the background, use it at the next start).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { setClient, type Client } from '@/analytics';
import { currentUpdate, reportUpdates, watchUpdates, type UpdatesApi } from '@/updates/ota';

const root = join(__dirname, '..');
const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo;
const eas = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8'));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const plugin = require('../plugins/with-update-channel') as {
  updateChannel: (env: Record<string, string | undefined>) => string;
  setIosChannel: (plist: Record<string, unknown>, channel: string) => Record<string, unknown>;
  setAndroidChannel: (manifest: AndroidManifest, channel: string) => AndroidManifest;
};
type MetaData = { $: { 'android:name': string; 'android:value': string } };
type AndroidManifest = { manifest: { application: { 'meta-data'?: MetaData[] }[] } };

const PROJECT_ID = '72fb5274-759f-4ebb-ae5d-24e05365493f'; // @dailydoses/lockwords on expo.dev

describe('app settings', () => {
  it('belongs to the dailydoses Expo project', () => {
    expect(app.owner).toBe('dailydoses');
    expect(app.extra?.eas?.projectId).toBe(PROJECT_ID);
    expect(app.updates?.url).toBe(`https://u.expo.dev/${PROJECT_ID}`);
  });

  it('an update only reaches a build with the same native code (fingerprint, not the app version)', () => {
    // The version stays 1.0.0 across many builds, so "appVersion" would send new code to an old native build.
    expect(app.runtimeVersion).toEqual({ policy: 'fingerprint' });
  });

  it('checks at every start and never makes the learner wait for a download', () => {
    expect(app.updates.enabled).not.toBe(false);
    expect(app.updates.checkAutomatically).toBe('ON_LOAD');
    expect(app.updates.fallbackToCacheTimeout).toBe(0);
  });

  it('the channel is not in app.json: the build script picks it (so both channels share one fingerprint)', () => {
    expect(app.updates.requestHeaders).toBeUndefined();
    expect(app.plugins).toContain('./plugins/with-update-channel');
  });

  it('eas.json has a preview and a production profile, each on its own channel', () => {
    expect(eas.build.preview.channel).toBe('preview');
    expect(eas.build.production.channel).toBe('production');
  });

  it('has one command per channel to send an update', () => {
    expect(pkg.scripts['update:preview']).toMatch(/ota-update\.sh preview/);
    expect(pkg.scripts['update:production']).toMatch(/ota-update\.sh production/);
  });
});

describe('the channel a build listens on (plugins/with-update-channel.js)', () => {
  it('is preview when nothing is set (TestFlight and builds on our phones)', () => {
    expect(plugin.updateChannel({})).toBe('preview');
  });

  it('is production when the build asks for it', () => {
    expect(plugin.updateChannel({ LOCKWORDS_UPDATE_CHANNEL: 'production' })).toBe('production');
  });

  it('stops the build on a channel we do not have', () => {
    expect(() => plugin.updateChannel({ LOCKWORDS_UPDATE_CHANNEL: 'prod' })).toThrow(/preview or production/);
  });

  it('iOS: writes the channel header into Expo.plist and keeps other headers', () => {
    const out = plugin.setIosChannel({ EXUpdatesRequestHeaders: { 'x-other': '1' }, EXUpdatesURL: 'u' }, 'production');
    expect(out.EXUpdatesRequestHeaders).toEqual({ 'x-other': '1', 'expo-channel-name': 'production' });
    expect(out.EXUpdatesURL).toBe('u');
  });

  it('Android: writes the channel header into the manifest, once', () => {
    const manifest: AndroidManifest = { manifest: { application: [{ 'meta-data': [] }] } };
    plugin.setAndroidChannel(manifest, 'preview');
    plugin.setAndroidChannel(manifest, 'production');
    const items = manifest.manifest.application[0]['meta-data'] ?? [];
    const headers = items.filter((m) => m.$['android:name'] === 'expo.modules.updates.UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY');
    expect(headers).toHaveLength(1);
    expect(JSON.parse(headers[0].$['android:value'])).toEqual({ 'expo-channel-name': 'production' });
  });
});

function fakeUpdates(over: Partial<UpdatesApi> = {}) {
  let listener: ((event: { context: { isUpdatePending: boolean; downloadedUpdate?: { updateId: string } } }) => void) | null = null;
  const api = {
    isEnabled: true,
    updateId: 'u-1',
    channel: 'preview',
    runtimeVersion: 'fp-1',
    isEmbeddedLaunch: false,
    latestContext: { isUpdatePending: false },
    addUpdatesStateChangeListener: jest.fn((fn) => {
      listener = fn;
      return { remove: jest.fn() };
    }),
    reloadAsync: jest.fn(),
    ...over,
  } as unknown as UpdatesApi & { reloadAsync: jest.Mock };
  return { api, emit: (pending: boolean, id?: string) => listener?.({ context: { isUpdatePending: pending, downloadedUpdate: id ? { updateId: id } : undefined } }) };
}

describe('what the app knows about its update (src/updates/ota.ts)', () => {
  it('names the running update and its channel', () => {
    const { api } = fakeUpdates();
    expect(currentUpdate(api, 'ios')).toEqual({ update_id: 'u-1', update_channel: 'preview', update_embedded: false });
  });

  it('says when the code is the one built into the app', () => {
    const { api } = fakeUpdates({ isEmbeddedLaunch: true, updateId: 'emb-1' });
    expect(currentUpdate(api, 'ios')).toEqual({ update_id: 'emb-1', update_channel: 'preview', update_embedded: true });
  });

  it('nothing in a dev build, in Jest or on the web', () => {
    expect(currentUpdate(fakeUpdates({ isEnabled: false }).api, 'ios')).toBeNull();
    expect(currentUpdate(fakeUpdates().api, 'web')).toBeNull();
  });
});

describe('a new update while the app is open', () => {
  it('is reported once when it is downloaded, and the app never restarts by itself', () => {
    const { api, emit } = fakeUpdates();
    const seen: string[] = [];
    watchUpdates((id) => seen.push(id), api, 'ios');
    emit(false);
    emit(true, 'u-2');
    emit(true, 'u-2');
    expect(seen).toEqual(['u-2']);
    expect((api as unknown as { reloadAsync: jest.Mock }).reloadAsync).not.toHaveBeenCalled();
  });

  it('an update already downloaded before the watch started is reported too', () => {
    const { api } = fakeUpdates({ latestContext: { isUpdatePending: true, downloadedUpdate: { updateId: 'u-3' } } as unknown as UpdatesApi['latestContext'] });
    const seen: string[] = [];
    watchUpdates((id) => seen.push(id), api, 'ios');
    expect(seen).toEqual(['u-3']);
  });

  it('does nothing when updates are off or on the web', () => {
    const off = fakeUpdates({ isEnabled: false });
    watchUpdates(() => {}, off.api, 'ios');
    watchUpdates(() => {}, fakeUpdates().api, 'web');
    expect(off.api.addUpdatesStateChangeListener).not.toHaveBeenCalled();
  });
});

describe('analytics (docs/events.md)', () => {
  afterEach(() => setClient(null));

  it('the person gets the running update and channel; a downloaded update sends app_update_downloaded', () => {
    const calls: unknown[][] = [];
    const client: Client = {
      capture: (event, props) => void calls.push([event, props]),
      identify: (id, props) => void calls.push(['identify', id, props]),
      reset: () => {},
    };
    setClient(client);
    const { identify } = require('@/analytics') as typeof import('@/analytics');
    identify('learner-1');
    const { api, emit } = fakeUpdates();
    reportUpdates(api, 'ios');
    emit(true, 'u-9');
    expect(calls).toContainEqual(['$set', { $set: { update_id: 'u-1', update_channel: 'preview', update_embedded: false } }]);
    expect(calls).toContainEqual(['app_update_downloaded', { update_id: 'u-9' }]);
  });

  it('sends nothing when updates are off', () => {
    const calls: unknown[] = [];
    setClient({ capture: (e) => void calls.push(e), identify: () => {}, reset: () => {} });
    reportUpdates(fakeUpdates({ isEnabled: false }).api, 'ios');
    expect(calls).toEqual([]);
  });
});
