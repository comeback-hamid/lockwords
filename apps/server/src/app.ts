import { OpenAPIHono } from '@hono/zod-openapi';
import { cors } from 'hono/cors';

import { requireUser, type AuthSettings } from './auth.js';
import type { DeckJobs } from './decks/jobs.js';
import type { RandomWordsStore } from './decks/random-words.js';
import type { KaiStore } from './kai/chat.js';
import { appSettings } from './routes/app-settings.js';
import { health } from './routes/health.js';
import type { KaiChat } from './llm/kai-chat.js';
import type { Monitoring } from './monitoring.js';
import type { DeckMaker, NewCard } from './llm/make-deck.js';
import type { WordInfo } from './llm/word-info.js';
import type { KaiReplier } from './llm/kai-reply.js';
import type { LanguageChecker } from './llm/check-language.js';
import type { UseItJudge } from './llm/use-it.js';
import type { DeckPlanner, PlanItem } from './llm/plan-decks.js';
import type { ScriptTranslator } from './llm/translate-script.js';
import type { WordAsker } from './llm/ask-word.js';
import type { Profile } from './onboarding/profile.js';
import type { ReviewDay } from './review/day.js';
import type { CardState, Today } from './review/srs.js';
import { reviewPlanRoutes } from './review/routes.js';
import type { SpareJobs } from './review/spare.js';
import type { WordInfoHeal } from './review/word-info.js';
import type { ReviewStore } from './review/store.js';
import type { TodayEvent } from './review/summary.js';
import { deckRoutes, type Deck } from './routes/decks.js';
import { pictureRoutes } from './routes/pictures.js';
import type { PictureLibrary } from './plan/deck-picture.js';
import { kaiRoutes } from './routes/kai.js';
import type { WordPictureJobs } from './decks/word-pictures.js';
import { kaiChatRoutes } from './routes/kai-chat.js';
import { languageRoutes } from './routes/languages.js';
import { meRoutes } from './routes/me.js';
import { onboardingRoutes } from './routes/onboarding.js';
import { progressRoutes } from './routes/progress.js';
import { reviewRoutes } from './routes/review.js';
import { widgetRoutes } from './routes/widget.js';
import { notificationRoutes } from './routes/notifications.js';
import type { NotificationStore } from './db/notifications.js';
import type { WidgetState } from './widget/plan.js';
import { transcribeRoutes } from './routes/transcribe.js';
import type { Transcriber } from './llm/transcribe.js';
import type { VoiceJobs } from './voice/jobs.js';
import { voiceRoutes } from './voice/routes.js';
import { wordVoiceRoutes } from './voice/now-routes.js';
import type { VoiceDeps, VoiceStore } from './voice/voices.js';
import { wordTestRoutes } from './routes/word-test.js';
import type { WordPackMaker } from './llm/word-pack.js';
import type { WordTestStore } from './onboarding/word-test-store.js';
import type { LearnerPlanStore } from './db/plan.js';
import type { PlanJobs } from './plan/jobs.js';
import type { PlanChanges } from './kai/plan-change.js';
import { planRoutes } from './plan/routes.js';
import { profileRoutes } from './profile/routes.js';
import type { AccountStore } from './profile/account.js';
import type { LoginRemover } from './profile/login-remover.js';
import type { ProfileViewStore } from './profile/store.js';
import { kaiOnboardingRoutes, type OnboardingKaiDeps } from './kai/onboarding-routes.js';
import type { KaiNotices } from './kai/notice.js';
import { kaiNoticeRoutes } from './kai/notice-routes.js';
import type { KaiTab } from './kai/tab.js';
import { kaiTabRoutes } from './kai/tab-routes.js';
import { accessRoutes } from './access/routes.js';
import type { AccessSettings } from './access/rule.js';
import type { StoreReader } from './access/revenuecat.js';
import { revenuecatWebhook } from './access/webhook.js';
import type { AccessStore } from './access/store.js';
import { reportRoutes } from './reports/routes.js';
import type { ReportStore } from './reports/store.js';

export type UsersStore = {
  upsert(id: string, isGuest: boolean): Promise<{ id: string; isGuest: boolean; createdAt: Date }>;
};
export type ProfilesStore = {
  upsert(userId: string, profile: Profile): Promise<Profile>;
  get(userId: string): Promise<Profile | null>;
  // The answers from the onboarding chat. Only the fields that are set are saved. false = no profile yet.
  setChat(userId: string, answers: ChatAnswers): Promise<boolean>;
};
export type ChatAnswers = { name?: string; chatLanguage?: 'native' | 'target'; occupation?: string; targetDate?: string | null; targetNote?: string | null; firstWords?: string | null; goalAnswer?: string | null }; // goalAnswer: `goal` of PUT /v1/profile/chat (the profile's own `goal` is the goal picked before the chat)
export type DecksStore = {
  create(userId: string, deck: Pick<Deck, 'topic' | 'title' | 'reason' | 'cefr'> & { titleTranslation?: string | null }): Promise<Deck>; // a deck of 10 (onboarding)
  get(userId: string, id: string): Promise<Deck | null>; // null also for another user's deck
  saveCards(id: string, cards: NewCard[], pictures?: boolean): Promise<Deck>; // also sets the deck to ready; pictures = they are being made now
  // Marks the deck and its cards as removed. `not_found` also for another user's deck. Optional so older test fakes still fit.
  remove?(userId: string, id: string): Promise<'removed' | 'not_found' | 'generating'>;
};
// The learner's kept word plan. null = none yet.
export type PlanStore = { get(userId: string): Promise<{ items: PlanItem[]; createdAt: Date } | null>; save(userId: string, items: PlanItem[], now: Date): Promise<void> };
// The rows the Progress tab is counted from.
export type ProgressStore = {
  decks(userId: string): Promise<{ id: string; topic: string; title: string; cefr: string; kind: 'topic' | 'random'; words: { stage: number; known: boolean; hard: boolean; planted?: boolean }[] }[]>;
  startedSince(userId: string, day: string): Promise<number>;
  learningLanguage(userId: string): Promise<string>; // the profile's value (a code or a name); '' with no profile
};
// Kai's onboarding script in one language (key → line). null = not translated yet.
export type KaiScriptStore = { get(language: string): Promise<Record<string, string> | null>; save(language: string, lines: Record<string, string>): Promise<void> };
// Card pictures (decks/pictures.ts). A picture is a small WebP kept in our database and served at /pictures/<id>.
export type PicturesStore = {
  todo(deckId: string, cardId?: string): Promise<{ cardId: string; word: string; translation: string; pictureHint?: string | null }[]>; // cards with no picture yet, in order; `cardId` = only that card
  save(deckId: string, pictures: { cardId: string; data: Buffer }[]): Promise<void>;
  finish(deckId: string, status: 'ready' | 'failed'): Promise<void>; // ready = every card has its picture
  read(id: string): Promise<Buffer | null>;
};
export type ReviewCard = { id: string; deckId: string; deckTopic: string; deckTitleTranslation?: string; word: string; translation: string; example: string; exampleTranslation: string; stage: number; plantedAt?: Date | null; meaning?: string; info?: WordInfo; imageUrl?: string | null; voiceUrl?: string | null }; // imageUrl, voiceUrl: the stored paths, the route makes them full addresses. plantedAt (item 107): null = unseen
// The widget's kept plan and looks: one row per learner (src/widget/plan.ts).
export type WidgetStore = { get(userId: string): Promise<WidgetState | null>; save(userId: string, state: WidgetState): Promise<void> };
// b20-practice-minutes: a review day's practice time and goal, as the summary and the practice-time answer show them.
export type PracticeDay = { seconds: number; goalMinutes: number; goalReached: boolean };
export type WidgetWord = { id: string; word: string; translation: string; createdAt: Date; example: string; imageUrl?: string | null; stage?: number }; // imageUrl: the stored picture path; stage: 0 to 5
export type CardsStore = {
  round(userId: string, now: Date, today?: ReviewDay, deckId?: string): Promise<(ReviewCard & CardState)[]>; // today = due by review day and the daily number of new words
  // V2 review (src/review/store.ts): the round with its quick checks, spare words, check answers, the review day, the widget card.
  day?: ReviewStore['day'];
  takeSpare?: ReviewStore['takeSpare'];
  check?: ReviewStore['check'];
  markChecked?: ReviewStore['markChecked'];
  addNew?: ReviewStore['addNew'];
  startNext?: ReviewStore['startNext'];
  practiceState?: ReviewStore['practiceState'];
  practice?: ReviewStore['practice'];
  fill?: ReviewStore['fill']; // round 3
  practiceLater?: ReviewStore['practiceLater']; // round 3
  widgetCardOpen?: ReviewStore['widgetCardOpen'];
  closeWidgetCard?: ReviewStore['closeWidgetCard'];
  widgetAdded?: ReviewStore['widgetAdded'];
  practiceV3?: ReviewStore['practiceV3']; // V3 batch 3
  // What the learner did with this card today, for the "is it in today's round" check. Stores without history leave both out.
  today?(userId: string, cardId: string, day: string): Promise<Today>;
  // Saves the card and its history row together.
  saveSwipe?: ReviewStore['saveSwipe'];
  // Takes back the learner's newest swipe of that review day. null = nothing to take back (none today, or the newest was already undone).
  undoLast?: ReviewStore['undoLast'];
  // What the summary is made of: the learner's name, the review days that have a swipe (newest first), and that day's swipes (oldest first).
  // Has the learner any history before this review day? false = this is their first day (Use it shows on every card).
  reviewedBefore?(userId: string, day: string): Promise<boolean>;
  // Brings back a card marked "I know it". 'not_known' = the card is not known; 'not_found' = no such card for this user.
  restore?(userId: string, id: string, now: Date): Promise<{ id: string; stage: number; planted?: boolean } | 'not_known' | 'not_found'>;
  // days: the review days that count for the streak (b20: a day with practice time sent counts only with its goal reached;
  // src/review/practice-time.ts `countedDays`). practice: that day's practice time and goal (b20-practice-minutes).
  history?(userId: string, day: string): Promise<{ name: string | null; days: string[]; events: TodayEvent[]; early?: string[]; practice?: PracticeDay }>; // early: the words of today's early reviews that were remembered (no history row)
  // b20-practice-minutes: keeps the day's active practice seconds the phone sent (never down, a too-fast rise cut) and
  // marks the day's goal once it is reached.
  practiceTime?(userId: string, day: string, seconds: number, now: Date): Promise<PracticeDay>;
  get(userId: string, id: string): Promise<(ReviewCard & CardState) | null>; // null also for another user's card
  save(id: string, patch: CardState): Promise<void>;
  hardWords(userId: string): Promise<{ word: string; translation: string }[]>;
  widgetWords?(userId: string): Promise<WidgetWord[]>; // the hard words, for the widget plan
  // With no hard word the widget still shows a word (Hamid, 2026-12-23): due before `dayEnd`, then the words of the coming decks, then the rest.
  widgetFill?(userId: string, dayEnd: Date): Promise<(WidgetWord & { kind: 'review' | 'new' })[]>;
  languages(userId: string): Promise<{ learningLanguage: string; nativeLanguage: string; chatLanguage?: string | null; level?: string | null; cefr?: string | null }>; // chatLanguage: 'native' | 'target', the language Kai speaks in chats. level, cefr: for the practice language (build 18, `practiceIn`)
  remove?(userId: string, id: string): Promise<boolean>; // false = no such card for this user (or already removed)
  // Round 2: the example sentences Kai already gave for this card (oldest first), and keeping new ones. Stores without them (some tests) leave both out.
  examples?(cardId: string): Promise<string[]>;
  addExamples?(cardId: string, examples: string[]): Promise<void>;
};
// Everything after users is optional so tests of other routes do not have to fake it.
export type AppDeps = AuthSettings & { monitoring?: Monitoring; planChanges?: PlanChanges; kaiNotices?: KaiNotices; users: UsersStore; profiles?: ProfilesStore; decks?: DecksStore; deckMaker?: DeckMaker; cards?: CardsStore; widget?: WidgetStore; notifications?: NotificationStore; transcriber?: Transcriber; useItJudge?: UseItJudge; wordAsker?: WordAsker; kaiReplier?: KaiReplier; deckJobs?: DeckJobs; deckWaitMs?: number; wordTests?: WordTestStore; wordPackMaker?: WordPackMaker; languageChecker?: LanguageChecker; kai?: KaiStore; kaiChat?: KaiChat; kaiNow?: () => Date; reviewNow?: () => Date; webOrigins?: string[]; progress?: ProgressStore; plans?: PlanStore; deckPlanner?: DeckPlanner; kaiScripts?: KaiScriptStore; scriptTranslator?: ScriptTranslator; randomWords?: RandomWordsStore; pictures?: PicturesStore; wordPictures?: WordPictureJobs; voices?: Pick<VoiceStore, 'read'>; voiceJobs?: VoiceJobs; wordVoices?: VoiceDeps; learnerPlan?: LearnerPlanStore; planJobs?: PlanJobs; spareJobs?: SpareJobs; wordInfo?: WordInfoHeal; profileView?: ProfileViewStore; account?: AccountStore; loginRemover?: LoginRemover; deckPictures?: PictureLibrary; kaiTab?: KaiTab; access?: AccessStore; accessSettings?: AccessSettings; storeReader?: StoreReader; webhookSecret?: string; reports?: ReportStore; showReportFlag?: boolean; showAiPermission?: boolean } & OnboardingKaiDeps;

// Without deps (some unit tests) every /v1 route answers 401.
export function createApp(deps?: AppDeps) {
  const app = new OpenAPIHono();
  if (deps?.monitoring) app.onError(deps.monitoring.onError);
  // The web app calls us from a browser, from another address than ours: answer its pre-flight calls and say it may.
  // Phones do not need this. Allowed: the addresses in `webOrigins`, and any localhost port while developing.
  app.use(
    '*',
    cors({
      origin: (origin) => (origin && (deps?.webOrigins?.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) ? origin : null),
      allowHeaders: ['Authorization', 'Content-Type', 'X-Time-Zone', 'X-Practice'],
      allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      maxAge: 86400,
    }),
  );
  app.route('/health', health);
  app.route('/app-settings', appSettings(deps)); // read at every app start, before the login
  app.route('/pictures', pictureRoutes(deps?.pictures, deps?.deckPictures));
  app.route('/voices', voiceRoutes(deps?.voices));
  app.route('/webhooks/revenuecat', revenuecatWebhook(deps ?? {})); // paywall-v3: its own secret, no learner token
  app.use('/v1/*', requireUser(deps));
  app.route('/v1', meRoutes(deps?.users));
  app.route('/v1', onboardingRoutes(deps?.users, deps?.profiles));
  app.route('/v1', wordTestRoutes(deps ?? {}));
  app.route('/v1', languageRoutes(deps?.languageChecker));
  app.route('/v1', deckRoutes(deps ?? {}));
  app.route('/v1', reviewRoutes(deps ?? {}));
  app.route('/v1', reviewPlanRoutes(deps ?? {}));
  app.route('/v1', transcribeRoutes(deps?.transcriber, deps?.cards ? (userId) => deps.cards!.languages(userId) : undefined));
  app.route('/v1', progressRoutes(deps ?? {}));
  app.route('/v1', widgetRoutes(deps ?? {}));
  app.route('/v1', notificationRoutes(deps ?? {}));
  app.route('/v1', kaiRoutes({ ...(deps ?? {}), chatLanguages: deps?.cards ? (userId) => deps.cards!.languages(userId) : undefined }));
  app.route('/v1', kaiChatRoutes(deps ?? {}));
  app.route('/v1', planRoutes(deps ?? {}));
  app.route('/v1', profileRoutes(deps ?? {}));
  // The onboarding chat reads the learner the plan will be made for (stream E).
  app.route('/v1', kaiOnboardingRoutes({ ...(deps ?? {}), onboardingLearner: deps?.onboardingLearner ?? (deps?.learnerPlan ? (userId) => deps.learnerPlan!.learner(userId) : undefined), onboardingMinutes: deps?.onboardingMinutes ?? (deps?.profileView ? async (userId) => (await deps.profileView!.view(userId))?.dailyMinutes ?? null : undefined) }));
  app.route('/v1', kaiNoticeRoutes(deps ?? {}));
  app.route('/v1', kaiTabRoutes(deps ?? {}));
  app.route('/v1', wordVoiceRoutes(deps ?? {}));
  app.route('/v1', accessRoutes(deps ?? {})); // free-limits: the plan, the limits and the day's practice sessions // a speaker with no sound yet asks for it (never the phone's voice)
  app.route('/v1', reportRoutes(deps ?? {})); // a learner reports a message of Kai
  app.openAPIRegistry.registerComponent('securitySchemes', 'bearer', { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' });
  app.doc31('/openapi.json', { openapi: '3.1.0', info: { title: 'Lockwords API', version: '1' } });
  return app;
}
