#!/usr/bin/env bash
# Send the app's JavaScript to phones over the air (EAS Update). How and when: docs/ota-updates.md.
# Usage (from the repo root or apps/mobile):
#   npm run update:preview -- "Fix the deck title"       TestFlight and our own phones
#   npm run update:production -- "Fix the deck title"    App Store and Play Store phones (after preview is checked)
# Needs EXPO_TOKEN in ~/.config/lockwords/secrets.env (never printed).
# An update only reaches builds with the same native code (runtime version = fingerprint, see app.json).
set -euo pipefail
CHANNEL=${1:-}; MESSAGE=${2:-}
case "$CHANNEL" in preview|production) ;; *) echo "Usage: ota-update.sh preview|production \"what changed\"" >&2; exit 1 ;; esac
[ -n "$MESSAGE" ] || { echo "Say what changed: npm run update:$CHANNEL -- \"what changed\"" >&2; exit 1; }
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT/apps/mobile"

# An update is made from committed code only, so we always know which commit is on the phones.
if [ -z "${LOCKWORDS_ALLOW_DIRTY:-}" ] && [ -n "$(git status --porcelain)" ]; then
  echo "There are changes that are not committed. Commit them first (or LOCKWORDS_ALLOW_DIRTY=1)." >&2; exit 1
fi
if [ "$CHANNEL" = production ] && [ -z "${LOCKWORDS_PREVIEW_CHECKED:-}" ]; then
  echo "Production: send the same commit to preview first and check it on TestFlight." >&2
  echo "Then run again with LOCKWORDS_PREVIEW_CHECKED=1 in front." >&2; exit 1
fi

set -a; . ~/.config/lockwords/secrets.env; set +a
[ -n "${EXPO_TOKEN:-}" ] || { echo "No EXPO_TOKEN in ~/.config/lockwords/secrets.env." >&2; exit 1; }
# The paywall buys through RevenueCat (docs/paywall.md). Without its public iPhone key the app could not sell: stop.
export EXPO_PUBLIC_REVENUECAT_IOS_KEY=${REVENUECAT_IOS_PUBLIC_KEY:-}
case "$EXPO_PUBLIC_REVENUECAT_IOS_KEY" in appl_*) ;; *) echo "No REVENUECAT_IOS_PUBLIC_KEY (appl_...) in ~/.config/lockwords/secrets.env." >&2; exit 1 ;; esac
# Android's key (Google Play, paywall-android). An update without it would stop Android from selling.
export EXPO_PUBLIC_REVENUECAT_ANDROID_KEY=${REVENUECAT_ANDROID_PUBLIC_KEY:-}
case "$EXPO_PUBLIC_REVENUECAT_ANDROID_KEY" in goog_*) ;; *) echo "No REVENUECAT_ANDROID_PUBLIC_KEY (goog_...) in ~/.config/lockwords/secrets.env." >&2; exit 1 ;; esac
# The update must talk to the cloud, like a TestFlight build (docs/testflight.md). Empty values win over .env.local.
export EXPO_PUBLIC_API_URL= EXPO_PUBLIC_SUPABASE_URL= EXPO_PUBLIC_SUPABASE_ANON_KEY=
# The testimonials' photos: from a private folder, never from git (docs/paywall.md). "{}" = the letters show.
EXPO_PUBLIC_TESTIMONIAL_PHOTOS=$(node "$ROOT/scripts/testimonial-photos.mjs" "$CHANNEL"); export EXPO_PUBLIC_TESTIMONIAL_PHOTOS
export NODE_ENV=production LANG=${LANG:-en_US.UTF-8} LOCKWORDS_UPDATE_CHANNEL=$CHANNEL

for p in ios android; do
  rv=$(npx expo-updates runtimeversion:resolve --platform "$p" 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).runtimeVersion))')
  echo "$p runtime version (fingerprint): $rv"
done
echo "Channel: $CHANNEL. Commit: $(git rev-parse --short HEAD). Message: $MESSAGE"
# Bundle first (the same export eas-cli runs), check it, then send that exact folder.
OUT=build/update; rm -rf "$OUT"
npx expo export --output-dir "$OUT" --dump-assetmap --platform ios --platform android --clear
# The local login service (port 54321) must not be inside it.
if grep -rEq '(localhost|127\.0\.0\.1):54321' "$OUT"/_expo 2>/dev/null; then
  echo "The bundle points at a local server (port 54321): stopped, nothing sent." >&2; exit 1
fi
[ -n "${LOCKWORDS_NO_SEND:-}" ] && { echo "LOCKWORDS_NO_SEND: bundle in apps/mobile/$OUT, nothing sent."; exit 0; }
npx -y eas-cli@28.3.1 update --channel "$CHANNEL" --environment "$CHANNEL" --message "$MESSAGE" --platform all \
  --skip-bundler --input-dir "$OUT" --non-interactive
echo "Sent. Phones on '$CHANNEL' download it at their next start and use it at the start after that."
