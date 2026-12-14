// The update channel a build listens on (EAS Update; docs/ota-updates.md).
//
// We build on this Mac, not on EAS Build, so nothing sets the channel for us. The build script picks it with
// LOCKWORDS_UPDATE_CHANNEL, and this plugin writes the `expo-channel-name` request header into the generated
// Expo.plist (iOS) and AndroidManifest.xml (Android):
//   preview     (the default) TestFlight builds and builds on our own phones
//   production  a build that goes to the App Store or the Play Store
//
// Why a plugin and not `updates.requestHeaders` in app.json: the runtime version is the project's fingerprint, and
// the fingerprint hashes the whole app config. A channel in the config would give preview and production builds two
// different fingerprints, so one update could not be sent (or republished) to both. The plugin writes the header in
// a mod, which runs only at prebuild, so both channels share one fingerprint.
const { withExpoPlist, withAndroidManifest } = require('expo/config-plugins');

const CHANNELS = ['preview', 'production'];
const HEADER = 'expo-channel-name';
const ANDROID_KEY = 'expo.modules.updates.UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY';

function updateChannel(env) {
  const channel = env.LOCKWORDS_UPDATE_CHANNEL || 'preview';
  if (!CHANNELS.includes(channel)) {
    throw new Error(`with-update-channel: LOCKWORDS_UPDATE_CHANNEL is "${channel}"; use preview or production`);
  }
  return channel;
}

function setIosChannel(plist, channel) {
  plist.EXUpdatesRequestHeaders = { ...(plist.EXUpdatesRequestHeaders || {}), [HEADER]: channel };
  return plist;
}

function setAndroidChannel(manifest, channel) {
  const app = manifest.manifest.application?.[0];
  if (!app) throw new Error('with-update-channel: AndroidManifest.xml has no <application>');
  const items = (app['meta-data'] = app['meta-data'] || []);
  const found = items.find((m) => m.$['android:name'] === ANDROID_KEY);
  const headers = { ...(found ? JSON.parse(found.$['android:value'] || '{}') : {}), [HEADER]: channel };
  if (found) found.$['android:value'] = JSON.stringify(headers);
  else items.push({ $: { 'android:name': ANDROID_KEY, 'android:value': JSON.stringify(headers) } });
  return manifest;
}

module.exports = function withUpdateChannel(config) {
  const channel = updateChannel(process.env);
  config = withExpoPlist(config, (c) => {
    c.modResults = setIosChannel(c.modResults, channel);
    return c;
  });
  config = withAndroidManifest(config, (c) => {
    c.modResults = setAndroidChannel(c.modResults, channel);
    return c;
  });
  return config;
};
module.exports.updateChannel = updateChannel;
module.exports.setIosChannel = setIosChannel;
module.exports.setAndroidChannel = setAndroidChannel;
