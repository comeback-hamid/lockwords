import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import * as SecureStore from '@/platform/key-store';

// Every key we keep in the iOS Keychain / Android Keystore. Add new ones here so a fresh install clears them.
// 'lockwords.kaiOpenerSeen' is no longer written (2026-12-08); it stays so older installs lose it too.
// 'lockwords.commitment' too: the commitment page is removed (build 18, item 118) and nothing reads the key.
export const SECURE_KEYS = ['lockwords.session', 'lockwords.aiPage' /* does the server show "Kai uses AI" */, 'lockwords.onboarded', 'lockwords.access' /* free-limits */, 'lockwords.introDone', 'lockwords.learning' /* the phone voice's language until 2026-12-14: kept so old installs lose it */, 'lockwords.reviewDot', 'lockwords.streakShown', 'lockwords.widgetCardDay', 'lockwords.editHintShown', 'lockwords.appLanguage', 'lockwords.appLanguageOwn', 'lockwords.feel', 'lockwords.widgetTold', 'lockwords.kaiOpenerSeen', 'lockwords.kaiNoticeRead', 'lockwords.commitment', 'lockwords.kaiButtonHintShown', 'lockwords.reminder', 'lockwords.rate', 'lockwords.practice', 'lockwords.moreMinutes', 'lockwords.loginAsk', 'lockwords.loginPending', 'lockwords.trialReminder', 'lockwords.firstPaywall' /* paywall-v3 */, 'lockwords.aiPermission'] as const;

// SecureStore values should stay under ~2 KB, and a Supabase session can be bigger. So we save it in pieces:
// "<key>" holds the number of pieces, "<key>.0", "<key>.1"… hold the text.
const PIECE = 1800;

async function removeItem(key: string) {
  const n = Number(await SecureStore.getItemAsync(key)) || 0;
  for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
  await SecureStore.deleteItemAsync(key);
}

export const sessionStorage = {
  async getItem(key: string) {
    const n = Number(await SecureStore.getItemAsync(key));
    if (!n) return null;
    let value = '';
    for (let i = 0; i < n; i++) {
      const piece = await SecureStore.getItemAsync(`${key}.${i}`);
      if (piece === null) return null; // a half-written value counts as no session
      value += piece;
    }
    return value;
  },
  async setItem(key: string, value: string) {
    await removeItem(key);
    const n = Math.ceil(value.length / PIECE);
    for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * PIECE, (i + 1) * PIECE));
    await SecureStore.setItemAsync(key, String(n));
  },
  removeItem,
};

// The iOS Keychain survives deleting the app. The marker file does not. No marker = fresh install = clear old secrets.
export async function clearOnFreshInstall() {
  if (Platform.OS === 'web') return; // a browser has no Keychain that outlives the app: nothing to clear
  const marker = new File(Paths.document, 'installed');
  if (marker.exists) return;
  for (const key of SECURE_KEYS) await removeItem(key);
  marker.create();
  fresh = true;
}

// The second half of a fresh install (Hamid, build 16, 2026-12-09: he deleted the app, installed it again, and was
// back in his old account with onboarding starting over). The login client reads the saved session as soon as the
// app starts and renews an old one; its answer can come after the clearing above and write the old account back.
// So before the guest sign-in: wait until the client is done with what it found (`settled`), then remove the session
// once more. Not part of `clearOnFreshInstall`: that one runs before the first screen and must not wait for a network.
let fresh = false;
export async function forgetOldSession(settled: () => Promise<unknown>) {
  if (!fresh) return;
  await settled().catch(() => {});
  await removeItem(SECURE_KEYS[0]);
  fresh = false;
}
