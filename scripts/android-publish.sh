#!/usr/bin/env bash
# Build the Android APK and publish it as the newest GitHub Release, so the lockwords.io button gives it.
# Usage: npm run android:publish      (raise android.versionCode in apps/mobile/app.json first, merge, then run on that commit)
#        npm run android:publish -- --no-build   publishes the APK already built from this commit (after a check on the emulator)
# Download link (always the newest): https://github.com/comeback-hamid/lockwords/releases/latest/download/Lockwords.apk
# See docs/android-release.md, "Publish the APK on lockwords.io".
set -euo pipefail
cd "$(dirname "$0")/.."
repo=comeback-hamid/lockwords
mobile=apps/mobile
version=$(node -p "require('./$mobile/app.json').expo.version")
code=$(node -p "require('./$mobile/app.json').expo.android.versionCode")
tag="android-$version-$code"
commit=$(git rev-parse HEAD)

# 1. Checks before the long build.
[[ -z "$(git status --porcelain -- apps scripts)" ]] || { echo "Uncommitted changes in apps/ or scripts/: commit them first." >&2; exit 1; }
git fetch -q origin
git branch -r --contains "$commit" | grep -q . || { echo "Commit $commit is not on GitHub: push it first." >&2; exit 1; }
if gh release view "$tag" -R "$repo" >/dev/null 2>&1; then
  echo "Release $tag already exists. Raise android.versionCode in $mobile/app.json (phones only install a higher one)." >&2; exit 1
fi

# 2. Build. Preview channel: the APK takes our over-the-air updates (docs/ota-updates.md).
export GRADLE_USER_HOME=${GRADLE_USER_HOME:-$HOME/.config/lockwords/gradle-home}
export LOCKWORDS_UPDATE_CHANNEL=${LOCKWORDS_UPDATE_CHANNEL:-preview}
apk="$mobile/build/android/Lockwords-$version.apk"
if [[ "${1:-}" == "--no-build" ]]; then
  [[ -f "$apk" ]] || { echo "No $apk to publish: run without --no-build." >&2; exit 1; }
  grep -q "expo-channel-name&quot;:&quot;$LOCKWORDS_UPDATE_CHANNEL&quot;" "$mobile/android/app/src/main/AndroidManifest.xml" \
    || { echo "The last build was not on the '$LOCKWORDS_UPDATE_CHANNEL' channel: stopped." >&2; exit 1; }
else
  bash scripts/android-release.sh
fi

# 3. Only an APK signed with the upload key may go out (a debug-signed one cannot update later).
sdk=${ANDROID_HOME:-$HOME/Library/Android/sdk}
signer=$(ls "$sdk"/build-tools/*/apksigner | sort -V | tail -1)
"$signer" verify --print-certs "$apk" | grep -q "certificate DN: CN=Lockwords" \
  || { echo "The APK is not signed with the Lockwords upload key: stopped (docs/android-release.md)." >&2; exit 1; }
built=$("$sdk"/build-tools/$(ls "$sdk"/build-tools | sort -V | tail -1)/aapt2 dump badging "$apk" | sed -n "s/.*versionCode='\([0-9]*\)'.*/\1/p")
[[ "$built" == "$code" ]] || { echo "The APK has versionCode $built, app.json says $code: stopped." >&2; exit 1; }

# 4. Keep a copy on this Mac.
keep="$HOME/apps/lockwords-builds/android"
mkdir -p "$keep"
cp "$apk" "$keep/Lockwords-$version-$code.apk"

# 5. Publish. The asset name stays Lockwords.apk, so the "latest" link never changes.
tmp=$(mktemp -d); cp "$apk" "$tmp/Lockwords.apk"
size=$(du -h "$tmp/Lockwords.apk" | cut -f1)
gh release create "$tag" "$tmp/Lockwords.apk" -R "$repo" --target "$commit" --latest \
  --title "Lockwords for Android $version ($code)" \
  --notes "Android app (APK, $size), built from $commit. Update channel: $LOCKWORDS_UPDATE_CHANNEL.

Install: open Lockwords.apk on your phone and allow installs from your browser when asked. It installs over an older Lockwords APK.

Newest APK, always: https://github.com/$repo/releases/latest/download/Lockwords.apk"
rm -rf "$tmp"

# 6. Check the public link answers with the new file.
sleep 5
url="https://github.com/$repo/releases/latest/download/Lockwords.apk"
remote=$(curl -sIL "$url" | awk 'tolower($1)=="content-length:"{n=$2} END{print n}' | tr -d '\r')
local_size=$(stat -f %z "$apk")
echo "Published $tag ($size). $url -> $remote bytes (local $local_size)."
[[ "$remote" == "$local_size" ]] || { echo "The link does not give the new file yet: check the release page." >&2; exit 1; }
