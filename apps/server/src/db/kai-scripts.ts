import { eq } from 'drizzle-orm';

import type { KaiScriptStore } from '../app.js';
import type { createDb } from './client.js';
import { kaiScripts } from './schema.js';

// Kai's onboarding script per language: translated once, read many times.
export function createKaiScriptStore(db: ReturnType<typeof createDb>['db']): KaiScriptStore {
  return {
    async get(language) {
      const [row] = await db.select({ lines: kaiScripts.lines }).from(kaiScripts).where(eq(kaiScripts.language, language));
      return row?.lines ?? null;
    },
    async save(language, lines) {
      // A kept copy from before a new key was added is replaced (else it would be translated again on every call).
      // Two first calls at once: both are good, the last one stays.
      await db.insert(kaiScripts).values({ language, lines }).onConflictDoUpdate({ target: kaiScripts.language, set: { lines } });
    },
  };
}
