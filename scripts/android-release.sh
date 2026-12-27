#!/usr/bin/env bash
# Build the Android release files: an APK to install by hand and an AAB for the Play Store.
# Usage: npm run android:release        Output: apps/mobile/build/android/ (not in git)
# The app talks to the cloud: a release build must never point at a Mac (see apps/mobile/src/config/backend.ts).
# Signing: with the upload key (docs/android-release.md) when its Gradle properties are set, else with the debug key.
set -euo pipefail
cd "$(dirname "$0")/../apps/mobile"
# Empty values win over apps/mobile/.env.local, so the built-in cloud addresses are used.
export EXPO_PUBLIC_API_URL= EXPO_PUBLIC_SUPABASE_URL= EXPO_PUBLIC_SUPABASE_ANON_KEY=
export NODE_ENV=production LANG=${LANG:-en_US.UTF-8}
# The update channel (docs/ota-updates.md): production for the Play Store. LOCKWORDS_UPDATE_CHANNEL=preview for a test APK.
export LOCKWORDS_UPDATE_CHANNEL=${LOCKWORDS_UPDATE_CHANNEL:-production}
case "$LOCKWORDS_UPDATE_CHANNEL" in preview|production) ;; *) echo "LOCKWORDS_UPDATE_CHANNEL must be preview or production." >&2; exit 1 ;; esac
npx expo prebuild -p android --clean --no-install
grep -q "expo-channel-name&quot;:&quot;$LOCKWORDS_UPDATE_CHANNEL&quot;" android/app/src/main/AndroidManifest.xml \
  || { echo "AndroidManifest.xml does not have update channel '$LOCKWORDS_UPDATE_CHANNEL': stopped." >&2; exit 1; }
echo "Over-the-air update channel: $LOCKWORDS_UPDATE_CHANNEL"
# Android sells Pro through Google Play (docs/paywall.md, paywall-android). Without RevenueCat's Google key the app
# could not sell: stop. The testimonials' photos come from a private folder, never from git.
set -a; . ~/.config/lockwords/secrets.env; set +a
export EXPO_PUBLIC_REVENUECAT_ANDROID_KEY=${REVENUECAT_ANDROID_PUBLIC_KEY:-}
case "$EXPO_PUBLIC_REVENUECAT_ANDROID_KEY" in goog_*) ;; *) echo "No REVENUECAT_ANDROID_PUBLIC_KEY (goog_...) in ~/.config/lockwords/secrets.env." >&2; exit 1 ;; esac
EXPO_PUBLIC_TESTIMONIAL_PHOTOS=$(node "../../scripts/testimonial-photos.mjs" "$LOCKWORDS_UPDATE_CHANNEL"); export EXPO_PUBLIC_TESTIMONIAL_PHOTOS
(cd android && ./gradlew -Dorg.gradle.jvmargs="-Xmx4096m -XX:MaxMetaspaceSize=1024m" app:assembleRelease app:bundleRelease -x lint -x test)
out=build/android
version=$(node -p "require('./app.json').expo.version")
mkdir -p "$out"
cp android/app/build/outputs/apk/release/app-release.apk "$out/Lockwords-$version.apk"
cp android/app/build/outputs/bundle/release/app-release.aab "$out/Lockwords-$version.aab"
# Say who signed the APK, so nobody ships a debug-signed file by mistake.
sdk=${ANDROID_HOME:-$HOME/Library/Android/sdk}
signer=$(ls "$sdk"/build-tools/*/apksigner 2>/dev/null | sort | tail -1)
if [[ -n "$signer" ]]; then
  who=$("$signer" verify --print-certs "$out/Lockwords-$version.apk" | sed -n 's/^.*[Ss]igner.*certificate DN: //p' | head -1)
  echo "signed by: $who"
  [[ "$who" == *"Android Debug"* ]] && echo "This is the DEBUG key: fine for a test, not for the Play Store (docs/android-release.md)." >&2
fi
ls -lh "$out"
