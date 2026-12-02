import { Hono } from 'hono';
import { z } from 'zod';

import type { VoiceStore } from './voices.js';

// Word sounds. No login, like card pictures: a player on a phone sends no token, and the address holds a random id
// nobody can guess. A sound never changes, so phones may keep it for a year.
export function voiceRoutes(voices?: Pick<VoiceStore, 'read'>) {
  return new Hono().get('/:id', async (c) => {
    const id = c.req.param('id');
    const data = voices && z.uuid().safeParse(id).success ? await voices.read(id) : null;
    if (!data) return c.json({ error: 'not_found' as const }, 404);
    return c.body(new Uint8Array(data), 200, { 'Content-Type': 'audio/mpeg', 'Content-Length': String(data.length), 'Cache-Control': 'public, max-age=31536000, immutable' });
  });
}

// A stored sound path ("/voices/<id>") as a full address the app can play; none = null.
export const voiceUrl = (origin: string, path: string | null | undefined) => (path ? `${origin}${path}` : null);
