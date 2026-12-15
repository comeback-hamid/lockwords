import { Hono } from 'hono';

// What the app looks like, set by us on the server, with no new app. The app reads it at every start, before anybody is
// signed in: no token, and nothing about a learner in it.

// The page "Kai uses AI" (Hamid, 2026-12-15: to be able to show or hide it from the server). Only "off" hides it.
export const showAiPermission = (setting: string | undefined) => setting?.trim().toLowerCase() !== 'off';

export const appSettings = (deps: { showAiPermission?: boolean } = {}) =>
  new Hono().get('/', (c) => c.json({ aiPermission: deps.showAiPermission ?? true }, 200, { 'Cache-Control': 'no-store' }));
