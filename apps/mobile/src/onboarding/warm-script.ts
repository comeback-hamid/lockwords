import { api } from '@/auth/boot';
import { isEnglish } from '@/onboarding/kai-script';
import type { LanguageChoice } from '@/onboarding/store';

// Kai's fixed lines in a language nobody used before take the server about 10 seconds to translate, and the chat
// waits 8 at most. So the app asks as soon as both languages are known (three screens before the chat): the server
// keeps the answer, and the chat's own call finds it ready. Nothing is shown, nothing fails.
export function warmKaiScript(speaks: LanguageChoice | null, learning: LanguageChoice | null): void {
  if (!speaks || !learning || (isEnglish(speaks) && isEnglish(learning))) return;
  void Promise.resolve()
    .then(() => api.fetchKaiScript(speaks.name, learning.name))
    .catch(() => undefined);
}
