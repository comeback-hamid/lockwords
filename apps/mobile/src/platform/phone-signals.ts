import { Platform, Settings } from 'react-native';

import { regionOf } from '@/i18n/region';

// What the phone says about where its owner is from, for the first-start language guess (src/i18n/guess.ts,
// b20-language-guess): every preferred language in order, the region ("IR") and the time zone ("Asia/Tehran").
// iOS: Settings → Language (all of them, not only the first) and the region from Settings → Language & Region.
// Android and the web: what the JavaScript engine reports. A value that cannot be read is left out; nothing throws.
export type PhoneSignals = { preferred: string[]; region: string | null; timeZone: string | null };

const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

export function phoneSignals(): PhoneSignals {
  const preferred: string[] = [];
  let locale: string | null = null;
  let timeZone: string | null = null;
  try {
    if (Platform.OS === 'ios') {
      const list = Settings.get('AppleLanguages') as unknown;
      if (Array.isArray(list)) preferred.push(...list.filter(text));
      const appleLocale = Settings.get('AppleLocale') as unknown;
      if (text(appleLocale)) locale = appleLocale;
    } else if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      preferred.push(...(navigator.languages ?? []).filter(text));
    }
  } catch {
    // no settings: the engine's values below
  }
  try {
    const options = Intl.DateTimeFormat().resolvedOptions();
    if (Platform.OS !== 'ios' || preferred.length === 0) {
      if (text(options.locale) && !preferred.includes(options.locale)) preferred.push(options.locale);
      if (!locale && Platform.OS !== 'ios' && text(options.locale)) locale = options.locale;
    }
    if (text(options.timeZone)) timeZone = options.timeZone;
  } catch {
    // no Intl: no time zone
  }
  return { preferred, region: regionOf(locale), timeZone };
}
