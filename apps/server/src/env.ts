import { z } from 'zod';

// All server settings come from here. Missing or bad values stop the server at start.
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(8787),
  DATABASE_URL: z.string().url(),
  // Supabase does login only. Local: `supabase start`. Cloud: the project URL.
  SUPABASE_URL: z.string().url().default('http://127.0.0.1:54321'),
  // Optional: without it the server makes the fixture deck (see src/llm/fixture.ts).
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  // Optional: the image model for deck pictures (OpenAI Images API). Without it: no pictures in production, a stand-in sheet elsewhere.
  OPENAI_API_KEY: z.string().min(1).optional(),
  OPENAI_IMAGE_MODEL: z.string().min(1).optional(),
  // Optional: another audio model for word sounds (default in src/voice/speech.ts). The key is OPENAI_API_KEY.
  OPENAI_SPEECH_MODEL: z.string().min(1).optional(),
  // Optional (2026-12-07, all languages since 2026-12-14): word sounds from ElevenLabs (src/voice/speech.ts). Off without the key.
  ELEVENLABS_API_KEY: z.string().min(1).optional(),
  ELEVENLABS_VOICE_ID: z.string().min(1).optional(),
  ELEVENLABS_MODEL: z.string().min(1).optional(),
  // How many ElevenLabs calls may be open at the same time (Starter allows 3, Creator 5; more answer 429).
  ELEVENLABS_AT_ONCE: z.coerce.number().int().min(1).max(20).default(3),
  // Every word sound is stretched to this speed, pitch kept (Hamid, 2026-12-14: slow and clear; src/voice/tempo.ts).
  // 1 = as the voice made it. ffmpeg's atempo takes 0.5 and up.
  WORD_SOUND_TEMPO: z.coerce.number().min(0.5).max(2).default(0.75),
  // The learned languages ElevenLabs says, comma separated, as the profile keeps them ("ar,fa"). Default: `all`
  // (Hamid, 2026-12-14: with the key, ElevenLabs says every language; OpenAI only when it fails).
  ELEVENLABS_LANGUAGES: z
    .string()
    .default('all')
    .transform((list) => list.split(',').map((l) => l.trim().toLowerCase()).filter(Boolean))
    .transform((list) => (list.length ? list : ['all'])), // empty = the default
  // b20-level-fit, the rollback switch (on by default): "false" = no first-round message from Kai and no new 20-swipe
  // notice, so the deck-fit check never runs (src/kai/notice.ts). The level rule stays.
  DECK_FIT: z
    .string()
    .default('true')
    .transform((v) => v.trim().toLowerCase() !== 'false'),
  // Kai chat step 1, the rollback switch (on by default): "false" = Kai's daily message is one of the kinds from
  // before (fun fact, quiz, …) and not a word note; nothing is made ahead (src/kai/tab.ts).
  KAI_NOTE: z
    .string()
    .default('true')
    .transform((v) => v.trim().toLowerCase() !== 'false'),
  // Kai chat step 1, part B, the rollback switch (on by default): "false" = a Kai tab answer ends as before (a
  // question, or fixed options), with no typed options and no closing (src/kai/tab.ts).
  KAI_TALK: z
    .string()
    .default('true')
    .transform((v) => v.trim().toLowerCase() !== 'false'),
  // free-limits (src/access/rule.ts, docs/product.md 9): off (default) = nobody is limited; test = only learners flagged
  // free with `npm run access:set`; on = every free learner. Read by `accessSettings`, which falls back to safe defaults.
  AI_PERMISSION_PAGE: z.string().optional(), // "off" = the app does not show the page "Kai uses AI" (src/routes/app-settings.ts)
  REPORT_FLAG: z.string().optional(), // "off" = no report flag on top of the Kai chats (Android); press and hold stays
  FREE_LIMITS: z.string().optional(),
  FREE_PRACTICE_MINUTES: z.string().optional(), // default 4
  FREE_LIMITS_PLATFORMS: z.string().optional(), // comma list, default "ios"
  FREE_WIDGET_LIMIT: z.string().optional(), // "on" = the widget is Pro only (off: the widget is free for now, Hamid 2026-12-14)
  // paywall-v3 (src/access/revenuecat.ts), all optional: without them nobody becomes Pro through the store.
  // REVENUECAT_SECRET_KEY: a RevenueCat API v2 key that may read customers. REVENUECAT_WEBHOOK_SECRET: the exact
  // Authorization header RevenueCat sends with each webhook (we make it up; at least 24 letters).
  REVENUECAT_SECRET_KEY: z.string().optional().transform((v) => v?.trim() || undefined),
  REVENUECAT_PROJECT_ID: z.string().default('proj091109d3'), // the project "Lockwords" at RevenueCat; a name, not a secret
  REVENUECAT_WEBHOOK_SECRET: z.string().optional().transform((v) => v?.trim() || undefined).refine((v) => !v || v.length >= 24, 'too short'),
  // Local runs only: how long the stand-in sheet takes, so the wait can be seen (milliseconds).
  FIXTURE_PICTURE_MS: z.coerce.number().default(0),
  // Optional: errors go to Sentry. Empty or missing = nothing is sent.
  SENTRY_DSN: z.string().optional().transform((dsn) => dsn || undefined),
  // Optional (login, 2026-12-14): Supabase's secret key, so Delete account also removes the login. Without it only our rows go.
  SUPABASE_SECRET_KEY: z.string().optional().transform((v) => v || undefined),
  // Optional: a "Sign in with Apple" key, so Delete account revokes Apple's token (src/profile/login-remover.ts).
  // APPLE_SIGNIN_KEY is the .p8 text (new lines may be written as \n). All four are needed, or Apple is skipped.
  APPLE_TEAM_ID: z.string().optional().transform((v) => v || undefined),
  APPLE_SIGNIN_KEY_ID: z.string().optional().transform((v) => v || undefined),
  APPLE_SIGNIN_KEY: z.string().optional().transform((v) => v || undefined),
  APPLE_CLIENT_ID: z.string().default('com.dailydoses.lockwords'),
  SUPABASE_JWT_ISSUER: z.string().url().default('http://127.0.0.1:54321/auth/v1'),
  // The web app's addresses that may call this API from a browser, comma separated ("https://app.example.com"). Localhost is always allowed.
  WEB_ORIGINS: z
    .string()
    .default('')
    .transform((list) => list.split(',').map((o) => o.trim()).filter(Boolean)),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const env = schema.parse(source);
  // Tests may only touch a database whose name contains "test".
  if (env.NODE_ENV === 'test' && !new URL(env.DATABASE_URL).pathname.includes('test')) {
    throw new Error('NODE_ENV=test needs a DATABASE_URL whose database name contains "test"');
  }
  return env;
}
