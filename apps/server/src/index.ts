import { fixtureTranscriber, openaiTranscriber } from './llm/transcribe.js';
import { JUDGE_MODEL, WRITER_MODEL } from './plan/model.js';
import { serve } from '@hono/node-server';
import { createRemoteJWKSet } from 'jose';
import { PgBoss } from 'pg-boss';

import { createApp } from './app.js';
import { createCardsStore } from './db/cards.js';
import { createKaiScriptStore } from './db/kai-scripts.js';
import { createPlanStore } from './db/plans.js';
import { createWidgetStore } from './db/widget.js';
import { createNotificationStore } from './db/notifications.js';
import { createProgressStore } from './db/progress.js';
import { createDb } from './db/client.js';
import { createDecksStore } from './db/decks.js';
import { createPicturesStore } from './db/pictures.js';
import { createKaiStore } from './db/kai.js';
import { createRandomWordsStore } from './decks/random-words.js';
import { createProfilesStore } from './db/profiles.js';
import { createUsersStore } from './db/users.js';
import { createWordTestStore } from './db/word-tests.js';
import { createQueuedDeckJobs } from './decks/queued-jobs.js';
import { createQueuedWordPictureJobs } from './decks/word-pictures.js';
import { loadEnv } from './env.js';
import { reportJobFailures } from './log.js';
import { createMonitoring } from './monitoring.js';
import { fixtureLanguageChecker } from './llm/check-language.js';
import { claudeDeckMaker, claudeDeckPlanner, claudeKaiChat, claudeKaiReplier, claudeLanguageChecker, claudeScriptTranslator, claudeUseItJudge, claudeWordAsker } from './llm/claude.js';
import { fixtureDeckMaker, fixtureDeckPlanner, fixtureKaiReplier, fixtureScriptTranslator, fixtureUseItJudge, fixtureWordAsker } from './llm/fixture.js';
import { fixtureSheetMaker, IMAGE_MODEL, openaiSheetMaker } from './llm/deck-pictures.js';
import { devClock, devClockRoutes } from './routes/dev-clock.js';
import { devPracticeReadyRoutes } from './routes/dev-practice-ready.js';
import { devV1LearnerRoutes } from './routes/dev-v1-learner.js';
import { devPictureRoutes, pictureDelay } from './routes/dev-pictures.js';
import { fixtureKaiChat } from './llm/kai-chat.js';
import { createQueuedVoiceJobs } from './voice/jobs.js';
import { ALL_LANGUAGES, ELEVENLABS_MODEL, elevenLabsSpeechMaker, openaiSpeechMaker, SPEECH_MODEL, speechFor } from './voice/speech.js';
import { canReplace, readCredits } from './voice/credits.js';
import { voiceFor } from './voice/native-voices.js';
import { slowSpeech } from './voice/tempo.js';
import { createVoiceStore } from './voice/store.js';
import { claudeWordPackMaker, fixtureWordPackMaker } from './llm/word-pack.js';
import { createLearnerPlanStore } from './db/plan.js';
import { createStoreReader } from './access/revenuecat.js';
import { accessSettings } from './access/rule.js';
import { createAccessStore } from './access/store.js';
import { showAiPermission } from './routes/app-settings.js';
import { showReportFlag } from './reports/routes.js';
import { createReportStore } from './reports/store.js';
import { createAccountStore } from './profile/account.js';
import { createLoginRemover } from './profile/login-remover.js';
import { createProfileViewStore } from './profile/store.js';
import { claudeQuickCheckMaker, fixtureQuickCheckMaker } from './llm/quick-checks.js';
import { claudeGapJudge, levelCheckedCheckMaker } from './llm/gap-level.js';
import { claudeWordInfoMaker, fixtureWordInfoMaker } from './llm/word-info.js';
import { createWordInfoStore } from './db/word-info.js';
import { createWordInfoHeal } from './review/word-info.js';
import { claudePlanTexts, fixturePlanTexts } from './llm/plan-texts.js';
import { claudePlanTailor, fixturePlanTailor } from './llm/tailor-plan.js';
import { claudeLevelJudge, fixtureLevelJudge } from './plan/level.js';
import { claudeCardChecker } from './plan/card-check.js';
import { claudeSentenceWriter, fixtureSentenceWriter } from './plan/sentence.js';
import { fixtureOnboardingKai } from './kai/onboarding.js';
import { claudeOnboardingKai } from './kai/onboarding-claude.js';
import { claudeContentMaker, fixtureContentMaker } from './plan/card-content.js';
import { createQueuedPlanJobs } from './plan/jobs.js';
import { createPlanChangeStore } from './db/plan-changes.js';
import { createKaiNotices } from './kai/notice.js';
import { createNoticeStore } from './kai/notice-store.js';
import { createPlanChanges, createQueuedPlanChangeJobs } from './kai/plan-change.js';
import { scriptReader } from './kai/script.js';
import { createQueuedNoteJobs } from './kai/note-jobs.js';
import { createKaiTab } from './kai/tab.js';
import { createKaiTabStore } from './kai/tab-store.js';
import { CHECKER_MODEL as NOTE_CHECKER, claudeNoteChecker, claudeNoteWriter, fixtureNoteChecker, fixtureNoteWriter, WRITER_MODEL as NOTE_WRITER } from './llm/kai-note.js';
import { claudeOpenerWriter, fixtureOpenerWriter } from './llm/kai-opener.js';
import { claudePlanChanger, fixturePlanChanger } from './llm/change-plan.js';
import { readLibrary } from './plan/deck-picture.js';
import { readTemplates } from './plan/template.js';
import { createQueuedSpareJobs } from './review/spare.js';
import { claudeDeckFit, fixtureDeckFit } from './llm/deck-fit.js';

const env = loadEnv();
// Errors and failed AI calls: a log line always, Sentry when SENTRY_DSN is set.
const monitoring = createMonitoring({ dsn: env.SENTRY_DSN });
reportJobFailures(monitoring.jobFailure);
const { watch } = monitoring;
const SONNET = 'claude-sonnet-5-5';
const HAIKU = 'claude-haiku-5-5';
const STRONG = 'claude-fable-5-2';
// Word content (plans, decks, cards, checks, word tests): gpt-6.2-astra with an OpenAI key, Claude Fable as backup
// (docs/content-recipe.md; Hamid, 2026-12-08: the strongest models only, never Sonnet or Haiku for content).
const WRITER = env.OPENAI_API_KEY ? WRITER_MODEL : STRONG;
const { db } = createDb(env.DATABASE_URL);
const profiles = createProfilesStore(db);
const decks = createDecksStore(db);
// No key (local runs) = the fixture deck for every topic.
const deckMaker = env.ANTHROPIC_API_KEY ? watch('make_deck', WRITER, claudeDeckMaker(env.ANTHROPIC_API_KEY, fetch, env.OPENAI_API_KEY)) : fixtureDeckMaker;
// Deck pictures: the real image model with a key; without one a stand-in sheet (never in production: no pictures there).
const pictures = createPicturesStore(db);
// The stand-in's wait can be changed while the server runs (`POST /dev/fixture-picture-ms`, test runs only; see below).
const standInPictures = !env.OPENAI_API_KEY && env.NODE_ENV !== 'production';
const fixtureDelay = pictureDelay(env.FIXTURE_PICTURE_MS);
const sheetMaker = env.OPENAI_API_KEY ? watch('deck_pictures', env.OPENAI_IMAGE_MODEL ?? IMAGE_MODEL, openaiSheetMaker(env.OPENAI_API_KEY, fetch, env.OPENAI_IMAGE_MODEL)) : standInPictures ? fixtureSheetMaker(fixtureDelay.get) : undefined;
// Background jobs live in our own Postgres (pg-boss makes its tables on first start).
const boss = new PgBoss(env.DATABASE_URL);
boss.on('error', (e) => {
  console.error('pg-boss', e.message);
  monitoring.jobFailure('pg-boss', e);
});
await boss.start();
// Word sounds: made by the audio model in a queue of their own. No key = no sounds (the app uses the phone's voice).
const voices = createVoiceStore(db);
// ElevenLabs says the languages in ELEVENLABS_LANGUAGES when its key is set (src/voice/speech.ts, `speechFor`).
// Every sound is then said slower, pitch kept (WORD_SOUND_TEMPO, 0.75; src/voice/tempo.ts): ElevenLabs and the OpenAI
// backup alike. Without ffmpeg (a Mac) the server logs it once and keeps sounds at normal speed.
const madeSpeech = speechFor({
  ...(env.OPENAI_API_KEY ? { openai: watch('word_sound', env.OPENAI_SPEECH_MODEL ?? SPEECH_MODEL, openaiSpeechMaker(env.OPENAI_API_KEY, fetch, env.OPENAI_SPEECH_MODEL)) } : {}),
  ...(env.ELEVENLABS_API_KEY ? { elevenlabs: watch('word_sound', env.ELEVENLABS_MODEL ?? ELEVENLABS_MODEL, elevenLabsSpeechMaker(env.ELEVENLABS_API_KEY, fetch, { atOnce: env.ELEVENLABS_AT_ONCE, voiceFor: (language) => voiceFor(language, env.ELEVENLABS_VOICE_ID), ...(env.ELEVENLABS_MODEL ? { model: env.ELEVENLABS_MODEL } : {}) })) } : {}),
  elevenLanguages: env.ELEVENLABS_LANGUAGES,
});
const speech = madeSpeech && slowSpeech(madeSpeech, { tempo: env.WORD_SOUND_TEMPO });
// The native voice of a language (native-voices.ts); with no ElevenLabs key, or a list of its languages, any kept sound is good.
const voiceOf = env.ELEVENLABS_API_KEY && env.ELEVENLABS_LANGUAGES.includes(ALL_LANGUAGES) ? (language: string) => voiceFor(language, env.ELEVENLABS_VOICE_ID) : undefined;
const wordVoices = speech ? { voices, speech, ...(voiceOf ? { voiceOf, mayReplace: async () => canReplace(await readCredits(env.ELEVENLABS_API_KEY!)) } : {}) } : undefined;
const voiceJobs = wordVoices ? await createQueuedVoiceJobs(boss, wordVoices) : undefined;

// V2: the learner's plan. Templates are files in apps/server/templates; no key = the stand-ins.
const learnerPlan = createLearnerPlanStore(db);
// A picture on every deck: the library ships as files (templates/pictures). A deck that is only one learner's gets its
// own picture drawn, with the real image model only: the stand-in's plain shapes would be worse than the closest picture.
const deckPictures = readLibrary();
const contentMaker = env.ANTHROPIC_API_KEY ? watch('card_content', WRITER, claudeContentMaker(env.ANTHROPIC_API_KEY, fetch, env.OPENAI_API_KEY)) : fixtureContentMaker;
// Walkthrough 2026-12-08: a second model checks that every other word of a gap sentence is at or below the learner's
// level, and writes a too-hard sentence again (src/llm/gap-level.ts). Every maker of checks uses it.
// The plan's decks get the judge apart (`gapJudge`): the first deck of a new plan is checked after it is saved.
const writtenChecks = env.ANTHROPIC_API_KEY ? watch('quick_checks', WRITER, claudeQuickCheckMaker(env.ANTHROPIC_API_KEY, fetch, env.OPENAI_API_KEY)) : fixtureQuickCheckMaker;
const gapJudge = env.ANTHROPIC_API_KEY ? watch('gap_level', JUDGE_MODEL, claudeGapJudge(env.ANTHROPIC_API_KEY, fetch)) : undefined;
const checkMaker = gapJudge ? levelCheckedCheckMaker(writtenChecks, gapJudge) : writtenChecks;
// Round 3: the judge of the level check (src/plan/level.ts). At most 12 s while a plan is made: then the frequency step alone.
const levelJudge = env.ANTHROPIC_API_KEY ? watch('level_check', JUDGE_MODEL, claudeLevelJudge(env.ANTHROPIC_API_KEY, fetch, 12_000)) : fixtureLevelJudge;
// The picture of a single word (a word kept from the chat, a spare word, a swapped word). No image model = no job.
const wordPictures = sheetMaker ? await createQueuedWordPictureJobs(boss, { pictures, sheetMaker }) : undefined;
const planJobs = await createQueuedPlanJobs(boss, {
  plan: learnerPlan,
  // Hamid, 2026-12-08: every plan is made live, English too (docs/v2/template-vs-live-2026-12-08.md). The stand-in
  // server keeps the templates: its stand-in model cannot write a real English plan, and the Maestro flows read them.
  ...(env.ANTHROPIC_API_KEY ? {} : { templates: readTemplates() }),
  tailor: env.ANTHROPIC_API_KEY ? watch('tailor_plan', WRITER, claudePlanTailor(env.ANTHROPIC_API_KEY, fetch, env.OPENAI_API_KEY)) : fixturePlanTailor,
  level: levelJudge, // round 3: the level check; since 2026-12-08 also every deck when it is prepared (src/plan/prepare.ts)
  // Hamid, 2026-12-08: a second model (Claude Fable, not the writer's company) checks and fixes every card (src/plan/card-check.ts).
  ...(env.ANTHROPIC_API_KEY ? { cardChecker: watch('card_check', JUDGE_MODEL, claudeCardChecker(env.ANTHROPIC_API_KEY, fetch)) } : {}),
  sentence: env.ANTHROPIC_API_KEY ? watch('plan_sentence', WRITER, claudeSentenceWriter(env.ANTHROPIC_API_KEY, fetch, env.OPENAI_API_KEY)) : fixtureSentenceWriter,
  texts: env.ANTHROPIC_API_KEY ? watch('plan_texts', WRITER, claudePlanTexts(env.ANTHROPIC_API_KEY, fetch, env.OPENAI_API_KEY)) : fixturePlanTexts,
  contentMaker,
  checkMaker: writtenChecks,
  ...(gapJudge ? { gapJudge } : {}),
  pictures,
  sheetMaker,
  deckPictures,
  deckSheetMaker: env.OPENAI_API_KEY ? sheetMaker : undefined,
  voices: voiceJobs, // a prepared deck's words get their sounds; the deck never waits for them
  wordPictures, // a look at the plan also starts the picture of a single card left with none (src/plan/pictures.ts)
});

// V2, stream H: Kai changes the plan in a background job (one strong model call).
const planChangeDeps = { changes: createPlanChangeStore(db), plan: learnerPlan, changer: env.ANTHROPIC_API_KEY ? watch('change_plan', WRITER, claudePlanChanger(env.ANTHROPIC_API_KEY, fetch, env.OPENAI_API_KEY)) : fixturePlanChanger, planJobs, level: levelJudge,
  // b20-level-fit: the deck-fit check (the judge is Claude Fable; the new words come from the content writer).
  fit: env.ANTHROPIC_API_KEY ? watch('deck_fit', JUDGE_MODEL, claudeDeckFit(env.ANTHROPIC_API_KEY, fetch, env.OPENAI_API_KEY)) : fixtureDeckFit };
const planChanges = createPlanChanges(planChangeDeps, await createQueuedPlanChangeJobs(boss, planChangeDeps));

// V2 review: the spare word that takes the place of a "Too easy" word gets its card, picture and sound in a job.
const cards = createCardsStore(db);
const spareJobs = await createQueuedSpareJobs(boss, { plan: learnerPlan, cards, contentMaker, checkMaker, wordPictures, voices: voiceJobs });
// The word info line of cards that have none (older words, words from Kai): filled when a round is read.
const wordInfo = createWordInfoHeal({ store: createWordInfoStore(db), maker: env.ANTHROPIC_API_KEY ? watch('word_info', WRITER, claudeWordInfoMaker(env.ANTHROPIC_API_KEY, fetch, env.OPENAI_API_KEY)) : fixtureWordInfoMaker });

// Local test runs: the review clock can be moved forward by whole days (`POST /dev/clock`, src/routes/dev-clock.ts).
const clock = devClock();

// Round 2: Kai notices that the new words are too easy or too hard (src/kai/notice.ts).
const kaiScripts = createKaiScriptStore(db);
const scriptTranslator = env.ANTHROPIC_API_KEY ? watch('translate_script', STRONG, claudeScriptTranslator(env.ANTHROPIC_API_KEY)) : fixtureScriptTranslator;

const noteJobs = await createQueuedNoteJobs(boss);
// Round 5: the Kai tab. The daily opener is written by the fast model; a sentence Kai asks for is judged like Use it.
const kaiTab = createKaiTab({
  store: createKaiTabStore(db),
  writer: env.ANTHROPIC_API_KEY ? watch('kai_opener', HAIKU, claudeOpenerWriter(env.ANTHROPIC_API_KEY)) : fixtureOpenerWriter,
  script: scriptReader({ kaiScripts, scriptTranslator }),
  cards,
  // Kai chat step 1: the daily note. The fast model writes it, a stronger one checks its facts, a job makes it ahead.
  note: env.KAI_NOTE,
  talk: env.KAI_TALK,
  noteWriter: env.ANTHROPIC_API_KEY ? watch('kai_note', NOTE_WRITER, claudeNoteWriter(env.ANTHROPIC_API_KEY)) : fixtureNoteWriter,
  noteChecker: env.ANTHROPIC_API_KEY ? watch('kai_note_check', NOTE_CHECKER, claudeNoteChecker(env.ANTHROPIC_API_KEY)) : fixtureNoteChecker,
  noteJobs,
  useItJudge: env.ANTHROPIC_API_KEY ? watch('use_it_feedback', SONNET, claudeUseItJudge(env.ANTHROPIC_API_KEY)) : fixtureUseItJudge,
});
await noteJobs.work((job) => kaiTab.makeToday(profiles, job.userId, new Date(), job.zone, () => new Date()));

const app = createApp({
  monitoring,
  reviewNow: standInPictures ? clock.now : undefined,
  learnerPlan,
  deckPictures,
  planChanges,
  profileView: createProfileViewStore(db),
  account: createAccountStore(db),
  access: createAccessStore(db), // free-limits
  reports: createReportStore(db),
  showReportFlag: showReportFlag(env.REPORT_FLAG),
  showAiPermission: showAiPermission(env.AI_PERMISSION_PAGE),
  accessSettings: accessSettings(env),
  ...(env.REVENUECAT_SECRET_KEY ? { storeReader: createStoreReader(env.REVENUECAT_SECRET_KEY, env.REVENUECAT_PROJECT_ID) } : {}), // paywall-v3
  webhookSecret: env.REVENUECAT_WEBHOOK_SECRET,
  loginRemover: createLoginRemover({
    supabaseUrl: env.SUPABASE_URL,
    secretKey: env.SUPABASE_SECRET_KEY,
    apple: env.APPLE_TEAM_ID && env.APPLE_SIGNIN_KEY_ID && env.APPLE_SIGNIN_KEY ? { teamId: env.APPLE_TEAM_ID, keyId: env.APPLE_SIGNIN_KEY_ID, key: env.APPLE_SIGNIN_KEY, clientId: env.APPLE_CLIENT_ID } : undefined,
  }),
  planJobs,
  spareJobs,
  wordInfo,
  keys: createRemoteJWKSet(new URL('/auth/v1/.well-known/jwks.json', env.SUPABASE_URL)),
  issuer: env.SUPABASE_JWT_ISSUER,
  users: createUsersStore(db),
  profiles,
  decks,
  deckMaker,
  deckJobs: await createQueuedDeckJobs(boss, db, { profiles, decks, deckMaker, pictures, sheetMaker, voiceJobs }),
  pictures,
  voices,
  voiceJobs,
  ...(wordVoices ? { wordVoices } : {}), // POST /v1/voices/word: the sound now, for a speaker that has none yet
  cards,
  languageChecker: env.ANTHROPIC_API_KEY ? watch('check_language', SONNET, claudeLanguageChecker(env.ANTHROPIC_API_KEY)) : fixtureLanguageChecker,
  useItJudge: env.ANTHROPIC_API_KEY ? watch('use_it_feedback', SONNET, claudeUseItJudge(env.ANTHROPIC_API_KEY)) : fixtureUseItJudge,
  wordAsker: env.ANTHROPIC_API_KEY ? watch('ask_word', SONNET, claudeWordAsker(env.ANTHROPIC_API_KEY)) : fixtureWordAsker,
  transcriber: env.OPENAI_API_KEY ? watch('transcribe', 'gpt-transcribe', openaiTranscriber(env.OPENAI_API_KEY)) : fixtureTranscriber,
  webOrigins: env.WEB_ORIGINS,
  kaiScripts,
  progress: createProgressStore(db),
  plans: createPlanStore(db),
  widget: createWidgetStore(db),
  notifications: createNotificationStore(db),
  deckPlanner: env.ANTHROPIC_API_KEY ? watch('plan_decks', STRONG, claudeDeckPlanner(env.ANTHROPIC_API_KEY)) : fixtureDeckPlanner,
  scriptTranslator,
  kaiNotices: createKaiNotices({ store: createNoticeStore(db), planChanges, script: scriptReader({ kaiScripts, scriptTranslator }), languages: (userId) => cards.languages(userId), deckFit: env.DECK_FIT, now: standInPictures ? clock.now : undefined }),
  kai: createKaiStore(db),
  // Round 5: the Kai tab. The daily opener is written by the fast model; a sentence Kai asks for is judged like Use it.
  kaiTab,
  randomWords: createRandomWordsStore(db),
  // A single word kept from the chat gets its picture in a job (no image model = no job, no picture).
  wordPictures,
  kaiChat: env.ANTHROPIC_API_KEY ? watch('kai_chat', SONNET, claudeKaiChat(env.ANTHROPIC_API_KEY), { nullIsFailure: true }) : fixtureKaiChat,
  wordTests: createWordTestStore(db),
  // No key = a typed language gets no word test (the listed 13 always have one).
  wordPackMaker: env.ANTHROPIC_API_KEY ? watch('word_pack', WRITER, claudeWordPackMaker(env.ANTHROPIC_API_KEY, fetch, env.OPENAI_API_KEY)) : fixtureWordPackMaker,
  kaiReplier: env.ANTHROPIC_API_KEY ? watch('kai_reply', HAIKU, claudeKaiReplier(env.ANTHROPIC_API_KEY)) : fixtureKaiReplier,
  onboardingKai: env.ANTHROPIC_API_KEY ? watch('onboarding_kai', STRONG, claudeOnboardingKai(env.ANTHROPIC_API_KEY)) : fixtureOnboardingKai,
});
// Local test runs only: never in production, never with a real image key.
if (standInPictures) {
  app.route('/', devPictureRoutes(fixtureDelay));
  app.route('/', devClockRoutes(clock));
  app.route('/', devV1LearnerRoutes(db));
  app.route('/', devPracticeReadyRoutes(db));
}
serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  console.log(`server on http://localhost:${info.port}`);
});
