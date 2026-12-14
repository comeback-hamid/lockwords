import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import type { DecksStore, PlanStore, ProfilesStore } from '../app.js';
import type { AuthUser } from '../auth.js';
import type { RandomWordsStore } from '../decks/random-words.js';
import type { WordPictureJobs } from '../decks/word-pictures.js';
import { kaiTurn, readChat, type KaiMessage, type KaiStore } from '../kai/chat.js';
import type { KaiNotices } from '../kai/notice.js';
import type { KaiTab } from '../kai/tab.js';
import type { OpenerKind } from '../kai/tab-store.js';
import type { PlanChanges } from '../kai/plan-change.js';
import type { KaiChat } from '../llm/kai-chat.js';
import { ALL_OPENER_KINDS } from '../kai/tab-store.js';
import type { VoiceJobs } from '../voice/jobs.js';
import { UnauthorizedSchema } from './me.js';

// The New words chat with Kai: read it, take a turn (or let Kai open), and the translation switch.

const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });
const error = <T extends string>(code: T, name: string) => z.object({ error: z.literal(code) }).openapi(name);
const BadRequest = error('bad_request', 'KaiBadRequest');
const NoProfile = error('no_profile', 'KaiNoProfile');
const TooMany = error('too_many_messages', 'KaiTooManyMessages');
const Unavailable = error('kai_unavailable', 'KaiUnavailable');
const DeckNotFound = error('not_found', 'KaiDeckNotFound');
const NotReady = error('deck_not_ready', 'KaiDeckNotReady');
const ChangeNotReady = error('change_not_ready', 'KaiChangeNotReady');
const unauthorized = { 401: json(UnauthorizedSchema, 'No valid login token') };
const security = [{ bearer: [] }];

// A word card on a Kai message: the word, the Random Words deck that takes it now (or took it), and what happened to it.
const WordSchema = z
  .object({ word: z.string(), translation: z.string(), example: z.string(), exampleTranslation: z.string(), addTo: z.string(), addToLabel: z.string().optional(), added: z.boolean(), already: z.boolean() })
  .openapi('KaiWord');
// A deck card under a Kai line. `status` is the deck's status now; `current` is true only for the newest line that has decks.
const ChatDeckSchema = z
  .object({ id: z.string(), title: z.string(), titleTranslation: z.string().nullable(), reason: z.string(), cefr: z.string(), wordCount: z.number().int(), status: z.enum(['proposed', 'generating', 'ready']), current: z.boolean() })
  .openapi('KaiChatDeck');
// A tap option: its text in the learned language, in the learner's own language (null = none), and what a tap does besides sending it.
// kind: what the option is (example, sentence, gap, quiz, add, about, more, try_again, better_way, another_word, skip,
// go_on, model). Optional: lines saved before Kai chat step 1 part B have none. The app sends only the tapped text.
const ChoiceSchema = z.object({ text: z.string(), translation: z.string().nullable(), action: z.enum(['show_plan']).nullable(), kind: z.string().optional() }).openapi('KaiChoice');
const ChangeState = z.enum(['working', 'done', 'failed']);
export const MessageSchema = z
  .object({
    id: z.string(),
    from: z.enum(['kai', 'user']),
    text: z.string(),
    translation: z.string().nullable(),
    createdAt: z.string(),
    word: WordSchema.optional(), // left out when the line has no word card
    decks: z.array(ChatDeckSchema).optional(), // left out when the line has no deck cards (most lines)
    planChange: z.object({ id: z.string(), state: ChangeState, told: z.boolean() }).optional(), // this line started a plan change
    planChanged: z.object({ state: z.enum(['done', 'failed']), added: z.array(z.string()), harder: z.number().int(), changed: z.number().int(), removed: z.array(z.string()) }).optional(), // the "What changed" card
    opener: z.object({ id: z.string(), kind: z.enum(ALL_OPENER_KINDS) }).optional(), // round 5: the last line of today's opener in the Kai tab
    sentence: z.object({ cardId: z.string(), word: z.string() }).optional(), // round 5: this line asks for a sentence with this word; the next typed text is judged
    words: z.array(WordSchema).optional(), // build 12 (93): several words under this line: a table with one "Add all" button
    source: z.enum(['onboarding', 'card', 'notice']).optional(), // build 12 (95): where the line was said when not in the Kai chat itself
    card: z.object({ cardId: z.string(), word: z.string(), translation: z.string(), stage: z.number().int() }).optional(), // build 12 (95): the card this line is about (the word chip)
  })
  .openapi('KaiMessage');
const NotFound = error('not_found', 'KaiNotFound');
const NoWord = error('no_word', 'KaiNoWord');
const AddedWordSchema = z.object({ deckId: z.string(), deckTitle: z.string(), deckLabel: z.string().optional(), count: z.number().int(), already: z.boolean() }).openapi('KaiAddedWord');
// Build 12 (93): what "Add all" gave, one entry per word of the line, in its order.
const AddedWordsSchema = z
  .object({ words: z.array(z.object({ word: z.string(), deckId: z.string(), deckTitle: z.string(), deckLabel: z.string().optional(), count: z.number().int(), already: z.boolean() })) })
  .openapi('KaiAddedWords');
const ChatSchema = z
  .object({
    messages: z.array(MessageSchema),
    options: z.array(z.string()),
    // Always sent. Optional in the shape, so app code and tests written before V2 still fit.
    choices: z.array(ChoiceSchema).optional(), // the same options, with translations
    menu: z.array(ChoiceSchema).optional(), // what the chat offers when there are no options: change my plan, own deck, add a word, a question
    translationOn: z.boolean(),
    nativeLanguage: z.string().nullable(),
    hasMore: z.boolean().optional(), // true when older messages are left; left out when there are none
  })
  .openapi('KaiChat');
// userMessage is a union, not `.nullable()`: on a named schema that makes a type the app cannot use.
// review (round 5): the turn was a sentence Kai asked for in the Kai tab, judged. counted = it moved the word like a Got it.
const ReviewSchema = z.object({ cardId: z.string(), word: z.string(), good: z.boolean(), counted: z.boolean(), stage: z.number().int() }).openapi('KaiSentenceReview');
const TurnSchema = z
  .object({ userMessage: z.union([MessageSchema, z.null()]), messages: z.array(MessageSchema), options: z.array(z.string()), choices: z.array(ChoiceSchema).optional(), action: z.enum(['review']).nullable(), review: ReviewSchema.optional(), turn: z.number().int().optional() })
  .openapi('KaiTurn');
// Exactly one of: the learner's text, `open` for Kai's opening, or an event: "deck_ready" (the words are made) and
// "deck_pictures" (the deck's picture run ended) with their deck, "plan_changed" (a plan change ended) with its change.
const TurnBody = z
  .object({ text: z.string().trim().min(1).max(500).optional(), open: z.literal(true).optional(), event: z.enum(['deck_ready', 'deck_pictures', 'plan_changed']).optional(), deckId: z.string().min(1).max(64).optional(), changeId: z.string().min(1).max(64).optional(), noticeId: z.string().max(64).optional(), tab: z.boolean().optional(), asked: z.enum(['add_word', 'make_deck']).optional(), manyWords: z.boolean().optional(), cardId: z.string().max(64).optional() }) // noticeId (round 4): the text was typed in Kai's message chat. tab (round 5): the turn is in the Kai tab; asked: the text answers Kai's question of "+ Add a word" or "+ Make your own deck". Build 12: manyWords = the app can show several words under one line; cardId = the text answers Kai's line about this card (the Kai button on a card)
  .refine((b) => [b.text, b.open, b.event].filter((v) => v !== undefined).length === 1, 'send one of text, open or event')
  .refine((b) => (b.event === 'plan_changed') === (b.changeId !== undefined), 'changeId comes with plan_changed')
  .refine((b) => b.asked === undefined || (b.tab === true && b.text !== undefined), 'asked comes with tab and text')
  .refine((b) => b.cardId === undefined || (b.tab === true && b.text !== undefined), 'cardId comes with tab and text')
  .refine((b) => (b.event === 'deck_ready' || b.event === 'deck_pictures') === (b.deckId !== undefined), 'deckId comes with a deck event')
  .openapi('KaiTurnRequest');

// `before` is a message id: the answer is the page just before that message.
const getChat = createRoute({
  method: 'get',
  path: '/kai/chat',
  security,
  request: { query: z.object({ before: z.string().optional() }) },
  responses: {
    200: json(ChatSchema, 'The newest 50 messages, oldest first. With `before`: the 50 before that message, and no options'),
    404: json(NotFound, '`before` is not a message of the caller'),
    ...unauthorized,
  },
});
const postTurn = createRoute({
  method: 'post',
  path: '/kai/chat/turns',
  security,
  request: { body: { required: true, content: { 'application/json': { schema: TurnBody } } } },
  responses: {
    200: json(TurnSchema, "Kai's new lines"),
    400: json(BadRequest, 'The request is not valid'),
    404: json(DeckNotFound, 'The event names a deck or a plan change that is not the caller’s'),
    409: json(z.union([NoProfile, NotReady, ChangeNotReady]), 'The user has no profile yet; or the event names a deck that is not ready, or a plan change that is still running'),
    429: json(TooMany, 'More than 200 messages in 24 hours'),
    502: json(Unavailable, 'The AI call failed; nothing was saved'),
    ...unauthorized,
  },
});
const putTranslation = createRoute({
  method: 'put',
  path: '/kai/chat/translation',
  security,
  request: { body: { required: true, content: { 'application/json': { schema: z.object({ on: z.boolean() }) } } } },
  responses: {
    200: json(z.object({ translationOn: z.boolean() }).openapi('KaiTranslation'), 'The saved choice'),
    400: json(BadRequest, 'The request is not valid'),
    409: json(NoProfile, 'The user has no profile yet'),
    ...unauthorized,
  },
});
const postAddWord = createRoute({
  method: 'post',
  path: '/kai/chat/messages/{id}/add-word',
  security,
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: json(AddedWordSchema, 'The deck that has the word now. Safe to repeat. `already` = the learner had this word, nothing was added'),
    404: json(NotFound, 'No such message'),
    409: json(NoWord, 'The message has no word card'),
    ...unauthorized,
  },
});
const postAddWords = createRoute({
  method: 'post',
  path: '/kai/chat/messages/{id}/add-words',
  security,
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: json(AddedWordsSchema, 'Every word of the line, with the deck that has it now. Safe to repeat. `already` = the learner had this word, nothing was added'),
    404: json(NotFound, 'No such message'),
    409: json(NoWord, 'The message has no list of words'),
    ...unauthorized,
  },
});

const getChange = createRoute({
  method: 'get',
  path: '/kai/plan-changes/{id}',
  security,
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: json(z.object({ id: z.string(), state: ChangeState }).openapi('KaiPlanChange'), 'How the plan change is doing. The app asks every 2 seconds, then sends the `plan_changed` event'),
    404: json(NotFound, 'No such plan change'),
    ...unauthorized,
  },
});

export const toMessage = (m: KaiMessage) => ({ id: m.id, from: m.from, text: m.text, translation: m.translation, createdAt: m.createdAt.toISOString(), ...(m.word ? { word: m.word } : {}), ...(m.decks?.length ? { decks: m.decks } : {}), ...(m.planChange ? { planChange: m.planChange } : {}), ...(m.planChanged ? { planChanged: m.planChanged } : {}), ...(m.opener ? { opener: { id: m.opener.id, kind: m.opener.kind as OpenerKind } } : {}), ...(m.sentence ? { sentence: m.sentence } : {}), ...(m.words?.length ? { words: m.words } : {}), ...(m.source ? { source: m.source } : {}), ...(m.card ? { card: m.card } : {}) });

type Deps = { kai?: KaiStore; profiles?: ProfilesStore; kaiChat?: KaiChat; kaiNow?: () => Date; randomWords?: RandomWordsStore; decks?: DecksStore; plans?: PlanStore; wordPictures?: WordPictureJobs; voiceJobs?: VoiceJobs; planChanges?: PlanChanges; kaiNotices?: KaiNotices; kaiTab?: KaiTab };

export function kaiChatRoutes(deps: Deps) {
  const need = <K extends keyof Deps>(key: K) => {
    const dep = deps[key];
    if (!dep) throw new Error(`${key} is not set`);
    return dep as NonNullable<Deps[K]>;
  };
  const all = () => ({ kai: need('kai'), profiles: need('profiles'), kaiChat: need('kaiChat'), decks: deps.decks, plans: deps.plans, planChanges: deps.planChanges });
  const now = () => (deps.kaiNow ? deps.kaiNow() : new Date());
  const app = new OpenAPIHono<{ Variables: { user: AuthUser } }>({
    defaultHook: (result, c) => (result.success ? undefined : c.json({ error: 'bad_request' as const }, 400)),
  });
  return app
    .openapi(getChat, async (c) => {
      const { before } = c.req.valid('query');
      // A malformed id is simply "not found".
      const chat = before === undefined || z.uuid().safeParse(before).success ? await readChat(all(), c.get('user').id, now(), before) : null;
      if (!chat) return c.json({ error: 'not_found' as const }, 404);
      const { hasMore, ...rest } = chat;
      return c.json({ ...rest, messages: chat.messages.map(toMessage), ...(hasMore ? { hasMore } : {}) }, 200);
    })
    .openapi(postTurn, async (c) => {
      const body = c.req.valid('json');
      const input =
        body.event === 'plan_changed' ? { event: body.event, changeId: body.changeId ?? '' } : body.event && body.deckId ? { event: body.event, deckId: body.deckId } : (body.text ?? null);
      // Round 4 (B3): text typed in Kai's message chat. Kai is told what the message said; after the turn a question
      // of step 2 counts as answered. A notice that is not open is ignored.
      const userId = c.get('user').id;
      const noticeId = typeof input === 'string' && body.noticeId && z.uuid().safeParse(body.noticeId).success ? body.noticeId : null;
      const said = noticeId && deps.kaiNotices ? await deps.kaiNotices.said(userId, noticeId).catch(() => null) : null;
      // Round 5: a text in the Kai tab (src/kai/tab.ts). Older app builds never send `tab`.
      const result =
        body.tab && deps.kaiTab && typeof input === 'string' && !said
          ? await deps.kaiTab.turn(all(), userId, input, now(), { ...(body.asked ? { asked: body.asked } : {}), ...(body.manyWords ? { manyWords: true } : {}), ...(body.cardId && z.uuid().safeParse(body.cardId).success ? { cardId: body.cardId } : {}), zone: c.req.header('X-Time-Zone') })
          : await kaiTurn(all(), userId, input, now(), { ...(said ? { said } : {}), zone: c.req.header('X-Time-Zone') });
      if (result.ok && said) await deps.kaiNotices!.typed(userId, noticeId!).catch(() => {});
      if (!result.ok) {
        if (result.error === 'not_found') return c.json({ error: result.error }, 404);
        if (result.error === 'no_profile' || result.error === 'deck_not_ready' || result.error === 'change_not_ready') return c.json({ error: result.error }, 409);
        if (result.error === 'too_many_messages') return c.json({ error: result.error }, 429);
        return c.json({ error: result.error }, 502);
      }
      return c.json({ userMessage: result.userMessage ? toMessage(result.userMessage) : null, messages: result.messages.map(toMessage), options: result.options, choices: result.choices, action: result.action, ...(result.review ? { review: result.review } : {}), ...(result.turn ? { turn: result.turn } : {}) }, 200);
    })
    .openapi(getChange, async (c) => {
      const { id } = c.req.valid('param');
      const change = z.uuid().safeParse(id).success ? await deps.planChanges?.get(c.get('user').id, id) : null;
      if (!change) return c.json({ error: 'not_found' as const }, 404);
      return c.json({ id: change.id, state: change.state }, 200);
    })
    .openapi(putTranslation, async (c) => {
      const { on } = c.req.valid('json');
      if (!(await need('kai').setTranslation(c.get('user').id, on))) return c.json({ error: 'no_profile' as const }, 409);
      return c.json({ translationOn: on }, 200);
    })
    .openapi(postAddWord, async (c) => {
      const { id } = c.req.valid('param');
      // A malformed id is simply "not found".
      const added = z.uuid().safeParse(id).success ? await need('randomWords').add(c.get('user').id, id) : { ok: false as const, error: 'not_found' as const };
      if (added.ok) {
        // The word is saved. Its picture is drawn in the background: the answer never waits for it, and a job that
        // cannot start loses only the picture.
        const { deckId } = added.result;
        if (added.cardId && deps.wordPictures) void Promise.resolve(added.cardId).then((cardId) => deps.wordPictures!.start(deckId, cardId)).catch(() => {});
        // Its sound too (voice/jobs.ts).
        if (added.cardId && deps.voiceJobs) void Promise.resolve(added.cardId).then((cardId) => deps.voiceJobs!.start({ cardId })).catch(() => {});
        // Round 5 (A6): a word really added is counted, with whether it came from Kai's opener.
        if (added.cardId && deps.kaiTab) await deps.kaiTab.wordAdded(c.get('user').id, id, now());
        return c.json(added.result, 200);
      }
      return added.error === 'no_word' ? c.json({ error: added.error }, 409) : c.json({ error: added.error }, 404);
    })
    .openapi(postAddWords, async (c) => {
      const { id } = c.req.valid('param');
      const store = need('randomWords');
      const added = z.uuid().safeParse(id).success && store.addAll ? await store.addAll(c.get('user').id, id) : { ok: false as const, error: 'not_found' as const };
      if (!added.ok) return added.error === 'no_word' ? c.json({ error: added.error }, 409) : c.json({ error: added.error }, 404);
      // As for one word: pictures and sounds in the background, and each word really added is counted.
      for (const { deckId, cardId } of added.made) {
        if (deps.wordPictures) void Promise.resolve(cardId).then((card) => deps.wordPictures!.start(deckId, card)).catch(() => {});
        if (deps.voiceJobs) void Promise.resolve(cardId).then((card) => deps.voiceJobs!.start({ cardId: card })).catch(() => {});
        if (deps.kaiTab) await deps.kaiTab.wordAdded(c.get('user').id, id, now());
      }
      return c.json({ words: added.words }, 200);
    });
}
