import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import type { ProfilesStore } from '../app.js';
import type { AuthUser } from '../auth.js';
import { logAiFailure } from '../log.js';
import { publicOrigin } from '../routes/pictures.js';
import { UnauthorizedSchema } from '../routes/me.js';
import { voiceUrl } from './routes.js';
import { voicePath } from './store.js';
import { voiceKey, wordVoice, type VoiceDeps } from './voices.js';

// Hamid, 2026-12-14: never the phone's own voice. A speaker whose word has no sound yet (a card whose sound job has not
// run, a word card in the Kai chat) asks here: the sound is found or made now, kept, and its address comes back.
// The language is the one the learner learns. `cardId` (optional): that card keeps the sound too, but only when it is
// the card's own word in its owner's language, so nobody can give a card another word's sound.

const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });
const error = <T extends string>(code: T, name: string) => z.object({ error: z.literal(code) }).openapi(name);
// A word or a short phrase from a card. Longer text is not a word: it is not said (each sound is a paid model call).
export const MAX_WORD_CHARS = 120;

const postWordVoice = createRoute({
  method: 'post',
  path: '/voices/word',
  security: [{ bearer: [] }],
  request: {
    body: { required: true, content: { 'application/json': { schema: z.object({ word: z.string().max(MAX_WORD_CHARS), cardId: z.string().optional() }).openapi('WordVoiceRequest') } } },
  },
  responses: {
    200: json(z.object({ voiceUrl: z.string() }).openapi('WordVoice'), 'The address of the word’s sound (MP3), ready to play'),
    400: json(error('bad_request', 'WordVoiceBadRequest'), 'No word, or too long'),
    401: json(UnauthorizedSchema, 'No valid login token'),
    404: json(error('no_profile', 'WordVoiceNoProfile'), 'No profile yet, so no language to say it in'),
    503: json(error('voice_unavailable', 'WordVoiceUnavailable'), 'The sound could not be made now; the app may ask again'),
  },
});

export function wordVoiceRoutes(deps: { wordVoices?: VoiceDeps; profiles?: ProfilesStore }) {
  const app = new OpenAPIHono<{ Variables: { user: AuthUser } }>({
    defaultHook: (result, c) => (result.success ? undefined : c.json({ error: 'bad_request' as const }, 400)),
  });
  return app.openapi(postWordVoice, async (c) => {
    const { word, cardId } = c.req.valid('json');
    if (!voiceKey(word)) return c.json({ error: 'bad_request' as const }, 400);
    const userId = c.get('user').id;
    const language = (await deps.profiles?.get(userId))?.learningLanguage;
    if (!language) return c.json({ error: 'no_profile' as const }, 404);
    if (!deps.wordVoices) return c.json({ error: 'voice_unavailable' as const }, 503);
    try {
      const id = await wordVoice(deps.wordVoices, language, word);
      if (cardId) await linkOwn(deps.wordVoices, cardId, language, word, id);
      return c.json({ voiceUrl: voiceUrl(publicOrigin(c), voicePath(id))! }, 200);
    } catch (e) {
      logAiFailure('word_sound', userId, e);
      return c.json({ error: 'voice_unavailable' as const }, 503);
    }
  });
}

// The card keeps the sound only when it is that card's word in the same language. Never throws.
async function linkOwn({ voices }: VoiceDeps, cardId: string, language: string, word: string, id: string) {
  const card = await voices.card(cardId).catch(() => null);
  if (card && voiceKey(card.word) === voiceKey(word) && card.language.trim().toLowerCase() === language.trim().toLowerCase()) await voices.link(cardId, id).catch(() => {});
}
