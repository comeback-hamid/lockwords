import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

// Is the phone silent? Round 5, part B: the short sounds are quiet when it is.
// iOS: always false here, because the `feel` audio mode already keeps the sounds quiet with the ring switch on silent.
// Android has no such mode, so the ringer is asked each time (our module, modules/lockwords-widget): silent and
// vibrate both count as silent. No module (Jest, a browser, an old build): not silent.
type Ringer = { ringerSilent?: () => boolean };

export function phoneSilent(): boolean {
  if (Platform.OS !== 'android') return false;
  try {
    return requireOptionalNativeModule<Ringer>('LockwordsWidget')?.ringerSilent?.() === true;
  } catch {
    return false;
  }
}
