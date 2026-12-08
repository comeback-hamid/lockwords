import { Platform, Settings } from 'react-native';

// The phone's own language, as a short code ("fa", "es", "pt-BR"), or null when it cannot be read. Used only before
// onboarding knows the learner's language (UX review 2026-12-07, #1): the first screens are then in the phone's
// language instead of English for everyone.
// iOS: the first of the learner's preferred languages (Settings → Language). It is read from the system settings, not
// from the app's own language, which iOS limits to the languages the app bundle lists.
// Android and the web: the language the JavaScript engine reports.
export function phoneLanguage(): string | null {
  try {
    if (Platform.OS === 'ios') {
      const first = (Settings.get('AppleLanguages') as string[] | undefined)?.[0];
      if (first) return first;
    }
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.language) return navigator.language;
    return Intl.DateTimeFormat().resolvedOptions().locale || null;
  } catch {
    return null;
  }
}
