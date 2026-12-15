import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import type { AuthUser } from '../auth.js';
import { languageName } from '../llm/make-deck.js';
import { UnauthorizedSchema } from '../routes/me.js';
import type { AccountStore } from './account.js';
import type { LoginRemover } from './login-remover.js';
import { LEVELS, type Profile } from '../onboarding/profile.js';
import { planCefr } from '../plan/template.js';
import { memoryOf } from './memory.js';
import { minutesOf } from '../review/practice-time.js';
import type { ProfileViewStore } from './store.js';

// The Profile tab (docs/v2/contract.md 6): the learner as the app shows them, and "Your memory".
const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });
const unauthorized = { 401: json(UnauthorizedSchema, 'No valid login token') };
const security = [{ bearer: [] }];
const count = z.number().int();

const MemorySchema = z
  // byStage[0] = stage 0 (unseen words and seeds together) … byStage[5] = mastered. Item 107, optional (an older server
  // has none): unseen = words not met yet; planted = the planted words at stage 0 to 5, so planted[0] = seeds only;
  // waitsInDays = the days a word waits at stage 0 to 5. gapsInDays: the waits at stage 1 to 5.
  .object({ byStage: z.array(count), new: count, learning: count, mastered: count, gapsInDays: z.array(count), unseen: count.optional(), planted: z.array(count).optional(), waitsInDays: z.array(count).optional() })
  .openapi('Memory');
const ProfileViewSchema = z
  .object({
    learningLanguage: z.string(),
    nativeLanguage: z.string(),
    learningName: z.string(), // "English", for "Learning English · speaks Spanish"
    nativeName: z.string(),
    level: z.string(),
    cefr: z.string().nullable(),
    planLevel: z.string().optional(), // b20-level-fit: the plan's level ("B1"); the app shows it in Profile
    goal: z.string(),
    goalOther: z.string().nullable(),
    exam: z.string().nullable(),
    wordsPerDay: count,
    dailyMinutes: count.optional(), // b20: the daily minimum, 2 to 4 (4 when none was saved); always sent, optional for older readers
    appLanguage: z.enum(['native', 'target']).nullable(),
    languageApps: z.string().optional(), // onboarding: how many language apps are on the phone; left out when never asked
    wouldPay: z.string().optional(), // onboarding: would they pay; left out when never asked
    name: z.string().nullable(),
    occupation: z.string().nullable(),
    targetDate: z.string().nullable(),
    targetNote: z.string().nullable(),
  })
  .openapi('ProfileView');
const WordsPerDaySchema = z.object({ wordsPerDay: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20)]) }).openapi('WordsPerDay');
const DailyMinutesSchema = z.object({ dailyMinutes: z.union([z.literal(2), z.literal(3), z.literal(4)]) }).openapi('DailyMinutes');
const AppLanguageSchema = z.object({ appLanguage: z.enum(['native', 'target']) }).openapi('AppLanguage');
const NoProfile = z.object({ error: z.literal('no_profile') }).openapi('NoProfile');
const BadRequest = z.object({ error: z.literal('bad_request') }).openapi('BadRequest');

const getMemory = createRoute({ method: 'get', path: '/memory', security, responses: { 200: json(MemorySchema, 'How many words sit at each step of spaced repetition'), ...unauthorized } });
const getProfile = createRoute({ method: 'get', path: '/profile', security, responses: { 200: json(ProfileViewSchema, 'The learner, as the Profile tab shows them'), 404: json(NoProfile, 'No profile yet'), ...unauthorized } });
const body = <T extends z.ZodType>(schema: T) => ({ body: { required: true, content: { 'application/json': { schema } } } });
const changed = { 200: json(ProfileViewSchema, 'The profile after the change'), 400: json(BadRequest, 'Not one of the allowed values'), 404: json(NoProfile, 'No profile yet'), ...unauthorized };
const putWordsPerDay = createRoute({ method: 'put', path: '/profile/words-per-day', security, request: body(WordsPerDaySchema), responses: changed });
const putDailyMinutes = createRoute({ method: 'put', path: '/profile/daily-minutes', security, request: body(DailyMinutesSchema), responses: changed });
const putAppLanguage = createRoute({ method: 'put', path: '/profile/app-language', security, request: body(AppLanguageSchema), responses: changed });

// Delete account: everything of the caller goes (account.ts). 204 also when there was nothing to remove.
// The body is optional (old apps send none). `appleCode`: a fresh authorization code from Sign in with Apple, so the
// server can revoke Apple's token (login-remover.ts).
const DeleteMeSchema = z.object({ appleCode: z.string().min(1).max(2000).optional() }).openapi('DeleteMe');
const deleteMe = createRoute({ method: 'delete', path: '/me', security, request: { body: { required: false, content: { 'application/json': { schema: DeleteMeSchema } } } }, responses: { 204: { description: 'Everything of this learner is removed, and the login too' }, 400: json(BadRequest, 'Not one of the allowed values'), ...unauthorized } });

type Deps = { profileView?: ProfileViewStore; account?: AccountStore; loginRemover?: LoginRemover };

export function profileRoutes(deps: Deps) {
  const store = () => {
    if (!deps.profileView) throw new Error('profileView is not set');
    return deps.profileView;
  };
  const out = (p: NonNullable<Awaited<ReturnType<ProfileViewStore['view']>>>) => ({
    ...p,
    dailyMinutes: minutesOf(p.dailyMinutes),
    appLanguage: p.appLanguage === 'native' ? ('native' as const) : p.appLanguage === 'target' ? ('target' as const) : null,
    learningName: languageName(p.learningLanguage),
    nativeName: languageName(p.nativeLanguage),
    // b20-level-fit: the level the plan uses; Profile shows it (the test's own level stays in `cefr`).
    ...((LEVELS as readonly string[]).includes(p.level) ? { planLevel: planCefr({ level: p.level as Profile['level'], cefr: p.cefr }) } : {}),
  });
  const app = new OpenAPIHono<{ Variables: { user: AuthUser } }>({
    defaultHook: (result, c) => (result.success ? undefined : c.json({ error: 'bad_request' as const }, 400)),
  });
  const routes = app
    .openapi(getMemory, async (c) => c.json(memoryOf(await store().words(c.get('user').id)), 200))
    .openapi(getProfile, async (c) => {
      const profile = await store().view(c.get('user').id);
      return profile ? c.json(out(profile), 200) : c.json({ error: 'no_profile' as const }, 404);
    })
    .openapi(putWordsPerDay, async (c) => {
      const profile = await store().change(c.get('user').id, c.req.valid('json'));
      return profile ? c.json(out(profile), 200) : c.json({ error: 'no_profile' as const }, 404);
    })
    .openapi(putDailyMinutes, async (c) => {
      const profile = await store().change(c.get('user').id, c.req.valid('json'));
      return profile ? c.json(out(profile), 200) : c.json({ error: 'no_profile' as const }, 404);
    })
    .openapi(putAppLanguage, async (c) => {
      const profile = await store().change(c.get('user').id, c.req.valid('json'));
      return profile ? c.json(out(profile), 200) : c.json({ error: 'no_profile' as const }, 404);
    })
    // Delete account is never refused for its body: old apps send none, some clients send a JSON content type with
    // an empty body, and a code that is not right only means Apple is not asked. So the body is read here, not by the
    // validator; the route stays in the OpenAPI document.
    .delete('/me', async (c) => {
      if (!deps.account) throw new Error('account is not set');
      const { id } = c.get('user');
      const appleCode = DeleteMeSchema.safeParse(await c.req.json().catch(() => ({}))).data?.appleCode;
      await deps.account.remove(id); // first: if this fails, the login stays and the learner can try again
      await deps.loginRemover?.remove(id, appleCode);
      return c.body(null, 204);
    });
  app.openAPIRegistry.registerPath(deleteMe);
  return routes;
}
