import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// paywall-android (Hamid, 2026-12-21): every way Android code reaches phones carries RevenueCat's Google key, and stops
// without it, so no Android build or update goes out that cannot sell.
for (const file of ['scripts/android-release.sh', 'scripts/ota-update.sh']) {
  test(`${file} needs the Google key`, () => {
    const s = readFileSync(file, 'utf8');
    assert.match(s, /EXPO_PUBLIC_REVENUECAT_ANDROID_KEY=\$\{REVENUECAT_ANDROID_PUBLIC_KEY:-\}/);
    assert.match(s, /goog_\*\) ;; \*\) echo "No REVENUECAT_ANDROID_PUBLIC_KEY/);
  });
}
test('the Android release carries the testimonials’ photos for its channel', () => {
  assert.match(readFileSync('scripts/android-release.sh', 'utf8'), /testimonial-photos\.mjs" "\$LOCKWORDS_UPDATE_CHANNEL"/);
});
