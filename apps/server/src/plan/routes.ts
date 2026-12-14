import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { WordInfoSchema } from '../llm/word-info.js';
import type { Context } from 'hono';

import type { DecksStore } from '../app.js';
import type { AuthUser } from '../auth.js';
import { PLAN_STEPS, type LearnerPlanStore, type PlanStatus } from '../db/plan.js';
import { UnauthorizedSchema } from '../routes/me.js';
import { imageUrl, publicOrigin } from '../routes/pictures.js';
import { voiceUrl as voiceAddress } from '../voice/routes.js';
import { pictureOf, type PictureLibrary } from './deck-picture.js';
import type { PlanJobs } from './jobs.js';
import { draftKey } from './draft.js';
import { appIsNative } from './learner.js';
import { checkOrder, goalWords, isMet, isStarted, listed, randomTitles } from './order.js';

// The learner's plan (docs/v2/contract.md 3 and 4): make it, watch it being made, read it, change its order,
// remove a deck, and the back of one card.
const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });
const error = <T extends string>(code: T, name: string) => z.object({ error: z.literal(code) }).openapi(name);
const unauthorized = { 401: json(UnauthorizedSchema, 'No valid login token') };
const security = [{ bearer: [] }];
const NoProfile = error('no_profile', 'NoProfile');
const NoPlan = error('no_plan', 'NoPlan');
const NotFound = error('not_found', 'NotFound');
const BadRequest = error('bad_request', 'BadRequest');

const PlanStatusSchema = z
  .object({ state: z.enum(['making', 'ready', 'failed']), steps: z.array(z.object({ key: z.enum(PLAN_STEPS), done: z.boolean() })) })
  .openapi('PlanStatus');
const PlanDeckSchema = z
  .object({
    id: z.string(),
    position: z.number().int(),
    title: z.string(),
    titleTranslation: z.string().nullable(),
    kind: z.enum(['plan', 'own', 'random']),
    wordCount: z.number().int(),
    state: z.enum(['skeleton', 'preparing', 'ready']),
    // The deck's picture, a full address. Always there (docs/v2/contract.md 3): the template picture, or the closest one
    // until the deck's own picture is drawn. Optional in the shape only for a server set up with no picture library.
    pictureUrl: z.string().optional(),
    stages: z.array(z.number().int()), // one per word still in the deck, 0 to 5 (an unseen word and a seed are both 0)
    // Item 107, optional (an older server has none). growth: one per word, in the order of `stages`: -1 = unseen (not a
    // plant yet), else the stage 0 (seed) to 5. planted: how many of the words are planted.
    growth: z.array(z.number().int()).optional(),
    planted: z.number().int().optional(),
    started: z.boolean(),
  })
  .openapi('PlanDeck');
const PlanSchema = z
  .object({ goalWords: z.number().int(), learnedWords: z.number().int(), plantedWords: z.number().int().optional() /* item 107: the planted words of the plan (met at least once, a seed counts; no Too easy word) */, sentence: z.string(), sentenceIn: z.object({ learning: z.string(), own: z.string().optional() }).optional() /* round 2: the sentence in both languages, for a chat whose translation switch picks the language (the onboarding plan box) */, deckCount: z.number().int(), wordsPerDay: z.number().int(), decks: z.array(PlanDeckSchema) })
  .openapi('Plan');
const CardBackSchema = z
  .object({ id: z.string(), word: z.string(), translation: z.string(), meaning: z.string().optional(), info: WordInfoSchema.optional() /* the word info line's codes (review/shapes.ts) */, example: z.string(), exampleTranslation: z.string(), pictureUrl: z.string().optional(), voiceUrl: z.string().optional(), stage: z.number().int(), planted: z.boolean().optional() })
  .openapi('CardBack');

const idParam = z.object({ id: z.string() });
const isUuid = (id: string) => z.uuid().safeParse(id).success;

// `with=level`: the app knows the step 'level' (round 3). Older builds do not ask and never get it.
const StepsQuery = z.object({ with: z.enum(['level']).optional() });
const postPlan = createRoute({
  method: 'post', path: '/plan', security, request: { query: StepsQuery },
  responses: { 202: json(PlanStatusSchema, 'The plan is being made (or is already there): poll GET /v1/plan/status'), 409: json(NoProfile, 'Save the profile first'), ...unauthorized },
});
// faster-plan part 2: the app calls it right after the profile is saved and never waits for it.
const PlanDraftSchema = z.object({ state: z.enum(['making', 'ready', 'failed']) }).openapi('PlanDraft');
const postDraft = createRoute({
  method: 'post', path: '/plan/draft', security,
  responses: { 202: json(PlanDraftSchema, 'The draft skeleton is being made from the saved profile (or a fresh one is there). It is no plan: POST /v1/plan makes the plan and uses it'), 409: json(NoProfile, 'Save the profile first'), ...unauthorized },
});
const getStatus = createRoute({ method: 'get', path: '/plan/status', security, request: { query: StepsQuery }, responses: { 200: json(PlanStatusSchema, 'How far the plan is'), 404: json(NoPlan, 'No plan was asked for yet'), ...unauthorized } });
const getPlan = createRoute({ method: 'get', path: '/plan', security, responses: { 200: json(PlanSchema, "The learner's plan"), 404: json(NoPlan, 'No plan yet'), ...unauthorized } });
const putOrder = createRoute({
  method: 'put', path: '/plan/order', security,
  request: { body: { required: true, content: { 'application/json': { schema: z.object({ deckIds: z.array(z.string()).max(200) }).openapi('PlanOrder') } } } },
  responses: {
    200: json(PlanSchema, 'The plan in the new order'),
    400: json(BadRequest, 'The list must name every plan and own deck once (single-word decks are not in it)'),
    404: json(NoPlan, 'No plan yet'),
    409: json(error('deck_started', 'DeckStarted'), 'A deck that is started cannot move'),
    ...unauthorized,
  },
});
const deletePlanDeck = createRoute({
  method: 'delete', path: '/plan/decks/{id}', security, request: { params: idParam },
  responses: { 200: json(PlanSchema, 'The plan without that deck'), 404: json(NotFound, 'No such deck'), ...unauthorized },
});
const getCard = createRoute({
  method: 'get', path: '/cards/{id}', security, request: { params: idParam },
  responses: { 200: json(CardBackSchema, 'The back of the card'), 404: json(NotFound, 'No such card'), 409: json(error('card_not_ready', 'CardNotReady'), 'The deck of this word is not prepared yet'), ...unauthorized },
});

const statusOut = (s: PlanStatus, level = false) => ({ state: s.state, steps: PLAN_STEPS.filter((key) => level || key !== 'level').map((key) => ({ key, done: s.steps.includes(key) })) });

type Deps = { learnerPlan?: LearnerPlanStore; planJobs?: PlanJobs; decks?: DecksStore; deckPictures?: PictureLibrary };

export function planRoutes(deps: Deps) {
  const need = <K extends keyof Deps>(key: K) => {
    const dep = deps[key];
    if (!dep) throw new Error(`${key} is not set`);
    return dep as NonNullable<Deps[K]>;
  };
  // Preparing more never fails or slows an answer about the plan.
  const keepPrepared = (userId: string) => deps.planJobs?.keepPrepared(userId).catch(() => {});

  async function planOut(c: Context, userId: string, status: PlanStatus) {
    const store = need('learnerPlan');
    const [rows, learner, learnedWords] = await Promise.all([store.decks(userId), store.learner(userId), store.learnedWords(userId)]);
    const origin = publicOrigin(c);
    const names = randomTitles(rows);
    const decks = listed(rows).map((d, position) => {
      const words = d.cards.filter((card) => !card.known); // a "Too easy" word left the deck
      const pictureUrl = imageUrl(origin, pictureOf(deps.deckPictures, d));
      return { id: d.id, position, title: names.get(d.id) ?? d.title, titleTranslation: d.kind === 'random' ? null : d.titleTranslation, kind: d.kind, wordCount: words.length, state: d.state, ...(pictureUrl ? { pictureUrl } : {}), stages: words.map((card) => card.stage), growth: words.map((card) => (isMet(card) ? card.stage : -1)), planted: words.filter(isMet).length, started: isStarted(d) };
    });
    const planWords = decks.reduce((n, d) => n + d.wordCount, 0);
    // The sentence is in the app's language for this learner (docs/product.md 7.6).
    const sentence = learner && appIsNative(learner) && status.sentenceNative ? status.sentenceNative : status.sentence;
    return { goalWords: goalWords(planWords, learnedWords), learnedWords, plantedWords: learnedWords, sentence, sentenceIn: { learning: status.sentence, ...(status.sentenceNative ? { own: status.sentenceNative } : {}) }, deckCount: decks.length, wordsPerDay: learner?.wordsPerDay ?? 10, decks };
  }

  const app = new OpenAPIHono<{ Variables: { user: AuthUser } }>({
    defaultHook: (result, c) => (result.success ? undefined : c.json({ error: 'bad_request' as const }, 400)),
  });
  return app
    .openapi(postPlan, async (c) => {
      const userId = c.get('user').id;
      const store = need('learnerPlan');
      if (!(await store.learner(userId))) return c.json({ error: 'no_profile' as const }, 409);
      if (await store.begin(userId)) await need('planJobs').start(userId).catch(() => store.end(userId, 'failed'));
      return c.json(statusOut((await store.status(userId))!, c.req.valid('query').with === 'level'), 202);
    })
    .openapi(postDraft, async (c) => {
      const userId = c.get('user').id;
      const store = need('learnerPlan');
      const learner = await store.learner(userId);
      if (!learner) return c.json({ error: 'no_profile' as const }, 409);
      const key = draftKey(learner);
      const jobs = deps.planJobs;
      if (jobs?.draft && (await store.beginDraft?.(userId, key))) await jobs.draft(userId).catch(() => store.saveDraft?.(userId, key, null));
      return c.json({ state: (await store.draft?.(userId))?.state ?? ('failed' as const) }, 202);
    })
    .openapi(getStatus, async (c) => {
      const status = await need('learnerPlan').status(c.get('user').id);
      return status ? c.json(statusOut(status, c.req.valid('query').with === 'level'), 200) : c.json({ error: 'no_plan' as const }, 404);
    })
    .openapi(getPlan, async (c) => {
      const userId = c.get('user').id;
      const status = await need('learnerPlan').status(userId);
      if (!status) return c.json({ error: 'no_plan' as const }, 404);
      void keepPrepared(userId); // a safety net: whatever was missed is started now, the answer does not wait
      return c.json(await planOut(c, userId, status), 200);
    })
    .openapi(putOrder, async (c) => {
      const userId = c.get('user').id;
      const store = need('learnerPlan');
      const status = await store.status(userId);
      if (!status) return c.json({ error: 'no_plan' as const }, 404);
      const { deckIds } = c.req.valid('json');
      const verdict = checkOrder(await store.decks(userId), deckIds);
      if (verdict === 'bad_order') return c.json({ error: 'bad_request' as const }, 400);
      if (verdict === 'deck_started') return c.json({ error: 'deck_started' as const }, 409);
      await store.reorder(userId, deckIds);
      await keepPrepared(userId); // a deck moved up may now be one of the next two
      return c.json(await planOut(c, userId, status), 200);
    })
    .openapi(deletePlanDeck, async (c) => {
      const userId = c.get('user').id;
      const { id } = c.req.valid('param');
      const status = await need('learnerPlan').status(userId);
      const remove = need('decks').remove;
      const removed = status && remove && isUuid(id) ? await remove.call(need('decks'), userId, id) : 'not_found';
      if (!status || removed !== 'removed') return c.json({ error: 'not_found' as const }, 404);
      await keepPrepared(userId);
      return c.json(await planOut(c, userId, status), 200);
    })
    .openapi(getCard, async (c) => {
      const { id } = c.req.valid('param');
      const card = isUuid(id) ? await need('learnerPlan').card(c.get('user').id, id) : null;
      if (!card) return c.json({ error: 'not_found' as const }, 404);
      if (card === 'not_ready') return c.json({ error: 'card_not_ready' as const }, 409);
      const { picturePath: path, voicePath: voice, ...back } = card;
      const origin = publicOrigin(c);
      const pictureUrl = imageUrl(origin, path), voiceUrl = voiceAddress(origin, voice);
      return c.json({ ...back, ...(pictureUrl ? { pictureUrl } : {}), ...(voiceUrl ? { voiceUrl } : {}) }, 200);
    });
}
