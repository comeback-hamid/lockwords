#!/bin/bash
# One command: a new build of the iPhone app goes to TestFlight (docs/testflight.md).
# Needs on this Mac: ~/.config/lockwords/secrets.env (ASC_KEY_ID, ASC_ISSUER_ID), the key in
# ~/.appstoreconnect/private_keys/AuthKey_<id>.p8, the "Apple Distribution" certificate in the keychain,
# and the two profiles "Lockwords AppStore" and "Lockwords Widgets AppStore" installed.
set -euo pipefail
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
set -a; . ~/.config/lockwords/secrets.env; set +a
# The paywall buys through RevenueCat (docs/paywall.md). Without its public iPhone key the app could not sell: stop.
export EXPO_PUBLIC_REVENUECAT_IOS_KEY=${REVENUECAT_IOS_PUBLIC_KEY:-}
case "$EXPO_PUBLIC_REVENUECAT_IOS_KEY" in appl_*) ;; *) echo "No REVENUECAT_IOS_PUBLIC_KEY (appl_...) in ~/.config/lockwords/secrets.env." >&2; exit 1 ;; esac
ROOT=$(cd "$(dirname "$0")/../.." && pwd); MOBILE="$ROOT/apps/mobile"
ASC="node $ROOT/scripts/ios/asc.mjs"
# LOCKWORDS_NO_UPLOAD=1: archive only, no upload (to check a build here). LOCKWORDS_BUILD=<n> sets the number.
# LOCKWORDS_UPDATE_CHANNEL=production: a build for the App Store (default preview; docs/ota-updates.md).
NO_UPLOAD=${LOCKWORDS_NO_UPLOAD:-}
# Each upload needs a build number higher than every earlier one: the last one in App Store Connect + 1.
if [ -n "${LOCKWORDS_BUILD:-}" ]; then BUILD=$LOCKWORDS_BUILD; else
LAST=$($ASC GET '/v1/builds?filter[app]=6839986144&sort=-version&limit=1&fields[builds]=version' | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s.slice(s.indexOf("{")));console.log(j.data[0]?.attributes.version||0)})')
BUILD=$((LAST + 1)); fi
echo "Build number $BUILD"
# Each build gets its own folder: many sessions share this Mac, and one shared folder let one session's archive be
# uploaded by another (build 6, 2026-12-06).
OUT=~/apps/lockwords-builds/ios/build-$BUILD
# A TestFlight build must talk to the cloud. Expo bakes EXPO_PUBLIC_* values from the shell and from apps/mobile/.env*
# into the app; the local stack (`npm run dev:up`) writes them to .env.local. Build 6 shipped with localhost in it, so
# the word test could not load on a phone. Stop here if any of them is set.
for v in EXPO_PUBLIC_API_URL EXPO_PUBLIC_SUPABASE_URL EXPO_PUBLIC_SUPABASE_ANON_KEY; do
  [ -z "${!v:-}" ] || { echo "$v is set in this shell: a TestFlight build must use the cloud. Unset it and run again." >&2; exit 1; }
done
for f in "$MOBILE"/.env "$MOBILE"/.env.local "$MOBILE"/.env.production "$MOBILE"/.env.production.local; do
  if [ -f "$f" ] && grep -Eq '^[[:space:]]*(export[[:space:]]+)?EXPO_PUBLIC_(API_URL|SUPABASE_URL|SUPABASE_ANON_KEY)=' "$f"; then
    echo "$f points the app at another server (EXPO_PUBLIC_*). Build from a folder without it, or move it aside." >&2; exit 1
  fi
done
# The update channel this build listens on (docs/ota-updates.md): preview for TestFlight, production for a build that
# goes to the App Store. Apple sends the same build to both, so pick production only for a build meant for the store.
export LOCKWORDS_UPDATE_CHANNEL=${LOCKWORDS_UPDATE_CHANNEL:-preview}
case "$LOCKWORDS_UPDATE_CHANNEL" in preview|production) ;; *) echo "LOCKWORDS_UPDATE_CHANNEL must be preview or production." >&2; exit 1 ;; esac
# The testimonials' photos: from a private folder, never from git (docs/paywall.md). "{}" = the letters show.
EXPO_PUBLIC_TESTIMONIAL_PHOTOS=$(node "$ROOT/scripts/testimonial-photos.mjs" "$LOCKWORDS_UPDATE_CHANNEL"); export EXPO_PUBLIC_TESTIMONIAL_PHOTOS
cd "$MOBILE" && npx expo prebuild -p ios --no-install && (cd ios && pod install)
got=$(/usr/libexec/PlistBuddy -c "Print :EXUpdatesRequestHeaders:expo-channel-name" ios/Lockwords/Supporting/Expo.plist 2>/dev/null || true)
[ "$got" = "$LOCKWORDS_UPDATE_CHANNEL" ] || { echo "Expo.plist has update channel '$got', not '$LOCKWORDS_UPDATE_CHANNEL': stopped." >&2; exit 1; }
echo "Over-the-air update channel: $LOCKWORDS_UPDATE_CHANNEL"
(cd ios && ruby "$ROOT/scripts/ios/manual-signing.rb")
# The app and the widget must carry the same build number. Xcode makes the widget's Info file from the build setting
# CURRENT_PROJECT_VERSION (GENERATE_INFOPLIST_FILE), so the archive below sets it too; the Info files alone were not
# enough (builds 4 and 5: app 4 or 5, widget 1).
for plist in ios/Lockwords/Info.plist ios/ExpoWidgetsTarget/Info.plist; do /usr/libexec/PlistBuddy -c "Set :CFBundleVersion $BUILD" "$plist"; done
rm -rf "$OUT/Lockwords.xcarchive" "$OUT/export"; mkdir -p "$OUT"
xcodebuild -workspace ios/Lockwords.xcworkspace -scheme Lockwords -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$OUT/Lockwords.xcarchive" archive -quiet CURRENT_PROJECT_VERSION="$BUILD"
APP="$OUT/Lockwords.xcarchive/Products/Applications/Lockwords.app"
for plist in "$APP/Info.plist" "$APP/PlugIns/ExpoWidgetsTarget.appex/Info.plist"; do
  got=$(/usr/libexec/PlistBuddy -c "Print :CFBundleVersion" "$plist")
  [ "$got" = "$BUILD" ] || { echo "Build number $got in $plist, not $BUILD: stopped before the upload." >&2; exit 1; }
done
echo "App and widget both carry build number $BUILD."
# Second check, on the built app itself: the local login service (port 54321) must not be inside it.
if strings "$APP/main.jsbundle" | grep -Eq '(localhost|127\.0\.0\.1):54321'; then
  echo "The built app points at a local server (port 54321): stopped before the upload." >&2; exit 1
fi
echo "The app talks to the cloud server."
# Third check: Apple rejected build 31 for the "audio" background mode (rule 2.5.4). Nothing in the app may ask for it.
if /usr/libexec/PlistBuddy -c "Print :UIBackgroundModes" "$APP/Info.plist" 2>/dev/null | grep -qw audio; then
  echo "The built app asks for background audio (UIBackgroundModes): Apple rejects that. Stopped before the upload." >&2; exit 1
fi
echo "No background audio."
if [ -n "$NO_UPLOAD" ]; then echo "LOCKWORDS_NO_UPLOAD: archive at $OUT/Lockwords.xcarchive, nothing uploaded."; exit 0; fi
xcodebuild -exportArchive -archivePath "$OUT/Lockwords.xcarchive" -exportPath "$OUT/export" -exportOptionsPlist "$ROOT/scripts/ios/export-options.plist" \
  -authenticationKeyPath "$HOME/.appstoreconnect/private_keys/AuthKey_$ASC_KEY_ID.p8" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID"
echo "Uploaded build $BUILD. Apple processes it in 10 to 30 minutes; the internal group gets it by itself."
