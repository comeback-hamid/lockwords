import { sql } from 'drizzle-orm';
import { boolean, customType, date, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, unique, uniqueIndex, uuid, bigserial } from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

// Drizzle tables live here. Migrations are add-only: add tables and columns; drop or rename in a later deploy.

export const users = pgTable('users', {
  id: uuid('id').primaryKey(), // = Supabase user id (token "sub")
  isGuest: boolean('is_guest').notNull(),
  widgetCardClosedAt: timestamp('widget_card_closed_at', { withTimezone: true }), // V2: the last time the widget setup card on Review home was closed
  widgetCardCloses: integer('widget_card_closes').notNull().default(0), // how often the card was closed. 1 = it comes back 2 days later; 2 = closed for good. 0 with closedAt set = a row from before the count (counts as 1)
  widgetAddedAt: timestamp('widget_added_at', { withTimezone: true }), // the first time the app said a widget is on the phone (POST /v1/widget/added); set = the card stays closed
  practiceV3: boolean('practice_v3').notNull().default(false), // V3 batch 3: the app shows Spell it and Make a sentence (header `X-Practice: 3` on a review call); an older app never gets them
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Onboarding answers (O1–O9). One row per user; a new save replaces the old one.
export const profiles = pgTable('profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  learningLanguage: text('learning_language').notNull(),
  nativeLanguage: text('native_language').notNull(),
  level: text('level').notNull(),
  knownWords: integer('known_words'),
  cefr: text('cefr'),
  goal: text('goal').notNull(),
  goalOther: text('goal_other'),
  interests: text('interests').array().notNull(),
  name: text('name'), // from the Kai chat (O10)
  chatLanguage: text('chat_language'), // 'native' | 'target' (O10b)
  kaiTranslationOn: boolean('kai_translation_on'), // New words chat: null = follow the level (on for A1/A2)
  // V2 (docs/v2/contract.md 1).
  exam: text('exam'), // 'ielts' | 'toefl' | 'gre' | 'cambridge' | 'other'; only with goal = 'exam'
  wordsPerDay: integer('words_per_day').notNull().default(10), // 5 | 10 | 15 | 20
  dailyMinutes: integer('daily_minutes'), // b20: the daily minimum, 2 | 3 | 4; null = 4 (every learner from before)
  appLanguage: text('app_language'), // 'native' | 'target'; null = follow the level
  languageApps: text('language_apps'), // 'none' | 'one' | 'two_or_three' | 'four_or_more'; null = never asked (before 2026-12-15)
  wouldPay: text('would_pay'), // 'yes' | 'maybe' | 'already_pays' | 'no'; null = never asked
  occupation: text('occupation'), // answers from the onboarding chat, free text
  targetDate: text('target_date'), // ISO date
  targetNote: text('target_note'),
  firstWords: text('first_words'),
  goalAnswer: text('goal_answer'), // round 2: what they want to reach in the next 3 to 6 months, in their words (`goal` above is the goal picked before the chat)
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const decks = pgTable('decks', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id),
  topic: text('topic').notNull(),
  title: text('title').notNull(),
  reason: text('reason').notNull(),
  cefr: text('cefr').notNull(),
  status: text('status').notNull().default('proposed'), // 'proposed' | 'generating' | 'ready'
  titleTranslation: text('title_translation'), // the title in the native language: decks Kai offers, and every deck of a V2 plan (src/plan/texts.ts)
  wordCount: integer('word_count').notNull().default(10), // how many cards the deck gets: 10 in onboarding, 10 to 30 from the chat
  kind: text('kind').notNull().default('topic'), // 'topic' | 'random' ("Random Words N": single words from the chat)
  removedAt: timestamp('removed_at', { withTimezone: true }), // set = the learner removed the deck. A mark, not a delete: chat messages point at decks.
  picturesStatus: text('pictures_status').notNull().default('none'), // 'none' | 'making' | 'ready' | 'failed' (decks/pictures.ts)
  // Pictures that failed are drawn again, a few times (src/plan/pictures.ts): how many runs were started, and when the last one was.
  picturesTries: integer('pictures_tries').notNull().default(0),
  picturesTriedAt: timestamp('pictures_tried_at', { withTimezone: true }),
  // The deck's own picture (src/plan/own-pictures.ts): drawn for a deck that is only this learner's, kept in card_pictures.
  // null = none (yet): the deck shows a picture of the library (src/plan/deck-picture.ts). Tries are counted like above.
  pictureId: uuid('picture_id'),
  pictureTries: integer('picture_tries').notNull().default(0),
  pictureTriedAt: timestamp('picture_tried_at', { withTimezone: true }),
  // V2 plan (src/plan/). planState: null = not a deck of the plan's template (an own deck or single words).
  // A plan deck keeps status 'proposed' until it is prepared, so V1 readers (the round, the lists) skip it.
  planState: text('plan_state'), // 'skeleton' | 'preparing' | 'ready'
  // When the last try to prepare this deck started (src/plan/jobs.ts): a failed try waits before the next one, and a
  // deck left "preparing" by a job that died is taken again after a while. null = never tried.
  prepareStartedAt: timestamp('prepare_started_at', { withTimezone: true }),
  position: integer('position'), // the place in the plan; null = not placed yet (single-word decks never are)
  situation: text('situation'), // one line: when the learner needs these words
  spares: jsonb('spares').$type<{ text: string; kind: string }[]>(), // harder words that replace "Too easy" words
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('decks_user').on(t.userId)]);

export const cards = pgTable('cards', {
  id: uuid('id').primaryKey().defaultRandom(),
  deckId: uuid('deck_id')
    .notNull()
    .references(() => decks.id),
  position: integer('position').notNull(),
  word: text('word').notNull(),
  translation: text('translation').notNull(),
  example: text('example').notNull(),
  exampleTranslation: text('example_translation').notNull(),
  meaning: text('meaning'), // a short definition in the learned language (top band only), for the options of pick the meaning; never sent on a card since 2026-12-23
  stage: integer('stage').notNull().default(0), // 0 = seed … 5 = full bloom, for a planted word (the server owns SRS); an unseen word has 0 too
  // SRS and plant growth (item 107, src/review/srs.ts). plantedAt: the first sight; null = unseen, not a plant yet.
  // misses: Hard swipes and wrong answers in a row (a Got it sets it back to 0); lastMissAt: the newest of them.
  plantedAt: timestamp('planted_at', { withTimezone: true }),
  misses: integer('misses').notNull().default(0),
  lastMissAt: timestamp('last_miss_at', { withTimezone: true }),
  dueAt: timestamp('due_at', { withTimezone: true }), // null = unseen or known
  known: boolean('known').notNull().default(false), // swiped up: never shown again
  hard: boolean('hard').notNull().default(false), // swiped left: goes to the lock screen
  lastReviewedAt: timestamp('last_reviewed_at', { withTimezone: true }), // last swipe or Use it; Kai tells the learner how much they practiced
  removedAt: timestamp('removed_at', { withTimezone: true }), // set = removed by the learner (the card alone, or with its deck). Every reader skips it.
  pictureHint: text('picture_hint'), // what to draw for this word, in English, from the word maker. Never shown.
  pictureId: uuid('picture_id'), // the card's picture in card_pictures; null = none (yet)
  voiceId: uuid('voice_id'), // the word's sound in word_voices; null = none (yet): the app uses the phone's own voice
  // V2 plan: a skeleton card has only its word (translation and example are ''), until its deck is prepared.
  kind: text('kind'), // 'word' | 'phrase' | 'phrasal_verb' | 'collocation' | 'idiom'
  band: text('band'), // 'easy' | 'at_level' | 'stretch'
  prepareTriedAt: timestamp('prepare_tried_at', { withTimezone: true }), // V2 spare word: when its card was last tried again (src/review/spare.ts). Spaces the tries out.
  // The word info line (src/llm/word-info.ts): codes for "noun · everyday · B1". null = none (a word made before
  // 2026-12-14, or a writer that gave none): the app shows no line. infoTriedAt: when the fill of a card with none was last tried.
  info: jsonb('info').$type<{ pos: string; register?: string; note?: string; level?: string }>(),
  infoTriedAt: timestamp('info_tried_at', { withTimezone: true }),
  replacesCardId: uuid('replaces_card_id'), // V2: this card is a spare word that took the place of that "Too easy" card (src/review/store.ts)
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('cards_deck_position').on(t.deckId, t.position), index('cards_replaces').on(t.replacesCardId).where(sql`replaces_card_id is not null`)]);

// Card pictures: small WebP files cut from a deck's picture sheet, served at /pictures/<id>.
// shortcut: kept in Postgres (about 10 to 25 KB each); move to object storage with a CDN when there are many decks.
export const cardPictures = pgTable('card_pictures', {
  id: uuid('id').primaryKey().defaultRandom(), // random, so the address cannot be guessed
  data: bytea('data').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Word sounds: one small MP3 per language and text, made once by the AI voice (src/voice/) and served at /voices/<id>.
// Shared by every card with that word. shortcut: kept in Postgres (about 10 KB each), like card pictures.
export const wordVoices = pgTable(
  'word_voices',
  {
    id: uuid('id').primaryKey().defaultRandom(), // random, so the address cannot be guessed
    language: text('language').notNull(), // the learned language as the profile has it, lower case ("es", or a typed name)
    text: text('text').notNull(), // the word or phrase that is said
    voice: text('voice').notNull().default(''), // the ElevenLabs voice its language had when it was made (native-voices.ts); '' = not known
    data: bytea('data').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('word_voices_language_text').on(t.language, t.text)],
);

// Typed-language word tests made by AI (docs/vocab-engine.md 1.3), kept and reused for every user of that language.
export const wordPacks = pgTable('word_packs', {
  language: text('language').primaryKey(), // the typed name, trimmed, lower case
  pages: jsonb('pages').$type<{ A: string[]; B: string[]; C: string[] }>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// The learner's word plan (Progress tab): the next deck ideas, made by the AI and kept (src/llm/plan-decks.ts).
export const deckPlans = pgTable('deck_plans', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  items: jsonb('items').$type<{ topic: string; words: number; kind: 'words' | 'phrases' | 'words + phrases' }[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// The widget plan (src/widget/plan.ts): the slots the server handed out, and how many looks each hard word had.
// One row per learner, replaced on every call. Looks never touch the cards table.
export const widgetPlans = pgTable('widget_plans', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  slots: jsonb('slots').$type<{ at: string; end: string; cardId: string; newLap?: true; night?: true }[]>().notNull(),
  looks: jsonb('looks').$type<Record<string, number>>().notNull(),
  countedUntil: timestamp('counted_until', { withTimezone: true }).notNull(),
});

// Kai's onboarding script in one language, translated once by the AI and kept (src/kai/script.ts).
export const kaiScripts = pgTable('kai_scripts', {
  language: text('language').primaryKey(), // the name or code as the app sends it, trimmed, lower case
  lines: jsonb('lines').$type<Record<string, string>>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Every finished word test, for tuning the word lists later (docs/vocab-engine.md 1.12).
export const wordTestResults = pgTable('word_test_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id),
  language: text('language').notNull(),
  version: integer('version').notNull(), // engine version (4)
  words: integer('words').notNull(),
  raw: integer('raw').notNull(),
  lo: integer('lo').notNull(),
  hi: integer('hi').notNull(),
  r50: integer('r50').notNull(),
  g: real('g').notNull(),
  realKnown: integer('real_known').notNull(),
  fakes: integer('fakes').notNull(),
  fn: integer('fn').notNull(),
  pages: text('pages').notNull(), // e.g. "ABC"
  reliable: boolean('reliable').notNull(),
  ticks: text('ticks').notNull(), // "A:1101…,B:…" (1 or 0 per item, file order)
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// The New words chat with Kai. One row per bubble. Kai's last line of a turn holds that turn's reply options.
export const kaiMessages = pgTable(
  'kai_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    role: text('role').notNull(), // 'kai' | 'user'
    text: text('text').notNull(),
    translation: text('translation'), // Kai's lines only; always saved, the app shows or hides it
    options: text('options').array().notNull().default([]),
    opening: boolean('opening').notNull().default(false), // part of a turn where Kai spoke first
    position: integer('position').notNull().default(0), // order inside one turn (same created_at)
    // The order the rows were saved in, for the whole table. The chat is read by time, then by this: two turns can have
    // the same time (the same millisecond, or a clock that stands still in a test), and `position` starts at 0 in each turn.
    seq: bigserial('seq', { mode: 'number' }).notNull(),
    deckIds: uuid('deck_ids').array().notNull().default([]), // deck ideas shown under this line (1 or 3), in order
    picturesDeckId: uuid('pictures_deck_id'), // set on Kai's "the pictures are ready" line, so Kai says it once per deck
    readyDeckId: uuid('ready_deck_id'), // set on Kai's "your deck is ready" line, so Kai says it once per deck
    // A word card on Kai's last line of a turn, and what adding it gave (src/decks/random-words.ts).
    word: jsonb('word').$type<{ word: string; translation: string; example: string; exampleTranslation: string; result?: { deckId: string; deckTitle: string; deckLabel?: string; count: number; already: boolean } }>(),
    // V2 (stream H). choices: the tap options with their text in the learner's own language and what a tap does; null = `options` only.
    choices: jsonb('choices').$type<{ text: string; translation: string | null; action: 'show_plan' | null; kind?: string }[]>(), // kind (Kai chat step 1, part B): who answers a tap, src/kai/options.ts
    planChangeId: uuid('plan_change_id'), // set on Kai's "I am changing your plan" line: the change it started
    planChangedId: uuid('plan_changed_id'), // set on Kai's "I changed your plan" line (it shows the card), so Kai says it once per change
    // Round 5, the Kai tab (src/kai/tab*.ts). openerId: Kai's last line of a daily opener. sentenceCardId: this line asks
    // for a sentence with this card's word; the next typed text is judged.
    openerId: uuid('opener_id'),
    sentenceCardId: uuid('sentence_card_id'),
    // A quiz Kai made in the chat ("Quiz me"): the card whose meaning is the right button. The tap is answered by the server.
    quizCardId: uuid('quiz_card_id'),
    // Build 12 (93): several words on Kai's last line of a turn (a table with "Add all"), each with what adding it gave.
    words: jsonb('words').$type<{ word: string; translation: string; example: string; exampleTranslation: string; result?: { deckId: string; deckTitle: string; deckLabel?: string; count: number; already: boolean } }[]>(),
    // Build 12 (95), Kai is one chat. source: where the line was said when it was not the Kai chat itself: 'onboarding',
    // 'card' (the Kai button on a card, the Make a sentence chat) or 'notice' (Kai's round message); null = the Kai chat.
    // cardId: the learner's card this line is about (the word chip under it).
    source: text('source'),
    cardId: uuid('card_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('kai_messages_user_time').on(t.userId, t.createdAt)],
);

// What Kai remembers about a learner: short plain sentences. At most 50 per user, oldest dropped.
export const kaiNotes = pgTable(
  'kai_notes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    text: text('text').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('kai_notes_user_time').on(t.userId, t.createdAt)],
);

// One row per swipe or good Use it sentence (the review history). Streak, today's numbers, the daily new-word
// limit and undo all read it. `before` and `after` are the card's state, so an undo needs no extra rule.
// lastReviewedAt (in `before` only, rows from 2026-12-02 on): the card's own value before the row, so an undo puts it back.
// plantedAt, misses, lastMissAt (item 107): rows from before have none. For them the word was unseen when stage is 0.
export type ReviewEventState = { stage: number; known: boolean; hard: boolean; dueAt: string | null; lastReviewedAt?: string | null; plantedAt?: string | null; misses?: number; lastMissAt?: string | null };
export const reviewEvents = pgTable(
  'review_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id),
    kind: text('kind').notNull(), // V2: 'got_it' | 'hard' | 'too_easy' | 'use_it' | 'check_right' | 'check_wrong'; rows before V2: 'easy' | 'known'
    reviewDay: date('review_day').notNull(), // the learner's review day (starts 04:00 on their clock), "YYYY-MM-DD"
    before: jsonb('before').$type<ReviewEventState>().notNull(),
    after: jsonb('after').$type<ReviewEventState>().notNull(),
    undoneAt: timestamp('undone_at', { withTimezone: true }), // set = taken back; it then counts nowhere
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('review_events_user_day').on(t.userId, t.reviewDay), index('review_events_card_time').on(t.cardId, t.createdAt)],
);

// V2: the learner's plan (src/plan/). One row per learner. Its decks are rows of `decks` with a position.
export const plans = pgTable('plans', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  state: text('state').notNull(), // 'making' | 'ready' | 'failed'; 'draft' = only a draft yet, no plan asked for (faster-plan part 2)
  steps: text('steps').array().notNull().default([]), // the steps that are done: 'pick' | 'tailor' | 'check' | 'first_deck' | 'pictures'
  templateId: text('template_id'), // null = the skeleton was made by the model (no template for that language)
  sentence: text('sentence').notNull().default(''), // one sentence for this learner, on the plan band
  sentenceNative: text('sentence_native'), // the same sentence in the learner's own language (src/plan/texts.ts); null = not made yet
  textsTriedAt: timestamp('texts_tried_at', { withTimezone: true }), // the last try to translate the plan's texts: one try a minute at most
  // faster-plan part 2 (2026-12-12): the skeleton made early from the profile alone (src/plan/draft.ts), while the
  // learner still answers Kai. makePlan tailors it. `draft_key` = the profile fields it was made from (`draftKey`):
  // a profile that changed makes it stale. `draft_state`: 'making' | 'ready' | 'failed'.
  draft: jsonb('draft').$type<{ title: string; titleTranslation?: string | null; situation?: string | null; items: { text: string; kind: string; band: string }[]; spares?: { text: string; kind: string }[] | null }[]>(),
  draftState: text('draft_state'),
  draftKey: text('draft_key'),
  draftStartedAt: timestamp('draft_started_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// V2 (stream H): a plan change the learner asked Kai for (src/kai/plan-change.ts). One runs at a time per learner.
export const planChanges = pgTable(
  'plan_changes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    request: text('request').notNull(), // what the learner wants, in Kai's words
    // b20-level-fit: who asked. 'kai' = the learner in Kai's chat; 'first_round' / 'notice' = the deck-fit check (src/plan/fit.ts),
    // whose data (the swipes) is kept in `request` as JSON.
    source: text('source').notNull().default('kai'),
    state: text('state').notNull().default('working'), // 'working' | 'done' | 'failed'
    summary: jsonb('summary').$type<{ added: string[]; harder: string[]; changed: string[]; removed: string[]; easier?: string[]; kept?: number }>(), // deck titles, when done
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('plan_changes_user_time').on(t.userId, t.createdAt)],
);

// V2: quick checks, two per prepared card (src/llm/quick-checks.ts). The round and the answers are stream B2.
export const quickChecks = pgTable(
  'quick_checks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id),
    type: text('type').notNull(), // 'gap' | 'meaning' | 'spell' | 'sentence' (V3 batch 3: no options, the prompt is the word)
    prompt: text('prompt').notNull(), // gap: the sentence with ______; meaning: the word
    options: text('options').array().notNull(), // gap: 3 (2 before 2026-12-14), meaning: 3
    // gap, made only for a learner at A0 or A1: the sentence in the learner's own language with ______, and the words that fill it.
    translation: text('translation'),
    translationAnswer: text('translation_answer'),
    answer: integer('answer').notNull(), // index of the right option
    optionsIn: text('options_in').notNull(), // 'native' | 'target'
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('quick_checks_card').on(t.cardId)],
);

// V2 review (src/review/): what belongs to one learner's review day. extraNew: new words added with "Learn 5 more".
// checked: the words whose quick check was answered or skipped that day (they come back as normal cards).
export const reviewDays = pgTable(
  'review_days',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    reviewDay: date('review_day').notNull(),
    extraNew: integer('extra_new').notNull().default(0),
    checked: jsonb('checked').$type<string[]>().notNull().default([]),
    // The newest quick-check answer (or skip) of the day and when it came: Undo takes it back when it is newer than the
    // newest swipe (an answer that moved nothing has no history row). null = none, or it was taken back.
    lastCheckCardId: uuid('last_check_card_id'),
    lastCheckAt: timestamp('last_check_at', { withTimezone: true }),
    lastCheckId: uuid('last_check_id'), // which check that was (round 2: a word has two, and Undo hands the same one back)
    // Round 2 (docs/v2/round-2.md 6). next: the newest "Continue" round of the day, its items in order; null = none yet.
    // practiced: the check types each word had that day (src/review/round.ts, `Practiced`).
    next: jsonb('next').$type<{ n: number; items: { cardId: string; checkId?: string; type?: 'gap' | 'meaning' | 'spell' | 'sentence'; again?: true }[] }>(), // again (round 5): a word card shown again
    practiced: jsonb('practiced').$type<Record<string, Partial<Record<'gap' | 'meaning' | 'spell' | 'sentence' | 'card', 'first' | 'right' | 'wrong' | 'skip' | 'later'>>>>().notNull().default({}),
    // Round 3 (docs/v2/round-3.md C): today's own round was filled up to 10 items with practice once, when it started.
    filled: boolean('filled').notNull().default(false),
    // b20-practice-minutes: the day's active practice seconds as the phone sent them (null = never sent that day, so the
    // day counts for the streak by its swipes, as before), when the last send came (a too-fast rise is cut), and when
    // the day's goal was reached (it stays reached).
    activeSeconds: integer('active_seconds'),
    practiceAt: timestamp('practice_at', { withTimezone: true }),
    goalMetAt: timestamp('goal_met_at', { withTimezone: true }),
    // free-limits: the practice minutes of the sessions started that day (the first session plus each "N more"),
    // what a free learner's 4 minutes a day count (src/access/). Not the clock: it runs on every screen.
    sessionMinutes: integer('session_minutes').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.reviewDay] })],
);

// free-limits (src/access/): one learner's plan. testPlan: set by `npm run access:set` for testers (wins over the
// store). proUntil and trial: the store's `pro` entitlement (RevenueCat, the paywall change). hadTrial: a trial was
// ever used. No row = free with a trial still to take.
export const learnerAccess = pgTable('learner_access', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  testPlan: text('test_plan').$type<'free' | 'pro'>(),
  proUntil: timestamp('pro_until', { withTimezone: true }),
  trial: boolean('trial').notNull().default(false),
  hadTrial: boolean('had_trial').notNull().default(false),
  source: text('source'), // 'test' | 'revenuecat'
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Round 2 (docs/v2/round-2.md 7, src/kai/notice*.ts): Kai notices that the new words are too easy or too hard.
// One row per thing Kai says: step 1 asks, step 2 tells what changed. A learner has at most one row that is not closed.
export const kaiNotices = pgTable(
  'kai_notices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').notNull(), // 'easy' | 'hard' | 'fit' (b20-level-fit: first-round rows only)
    step: integer('step').notNull(), // 1 | 2
    // step 1: 'open' (Kai asks) → 'watching' (the learner said yes; the next 20 words are counted) → 'closed'
    // step 2: 'changing' (the plan change runs) → 'ready' (Kai tells) → 'closed'
    state: text('state').notNull(),
    countFrom: timestamp('count_from', { withTimezone: true }).notNull(), // swipes on new words are counted from here
    quietUntil: timestamp('quiet_until', { withTimezone: true }), // Kai does not ask before this (7 days after a no or a change)
    planChangeId: uuid('plan_change_id'), // step 2: the change it started (plan_changes)
    // Round 4 (docs/v2/round-4.md B, contract 12b). flow 2: step 1 was opened by a flow-2 app (Kai only told), and
    // step 2 is a question first: 'open' (Kai asks) → 'changing' after a yes → 'ready' (the card) → 'closed'.
    flow: integer('flow').notNull().default(1),
    shows: integer('shows').notNull().default(0), // flow 2, step 2: how often the question was opened and not answered
    // b20-level-fit: 'swipes' = the 20-swipe notice; 'first_round' = Kai's message after the first round (one per learner;
    // kind 'fit' = the words looked right). A first-round row is one row through its life (open → changing → ready → closed).
    about: text('about').notNull().default('swipes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('kai_notices_user_time').on(t.userId, t.createdAt), uniqueIndex('kai_notices_one_live').on(t.userId).where(sql`${t.state} <> 'closed'`)],
);

// Round 2: every example sentence Kai gave for a card in Make a sentence and in questions about the word. Kai never
// gives the same one twice, in this chat or a later one (src/llm/examples.ts).
export const cardExamples = pgTable('card_examples', {
  id: uuid('id').primaryKey().defaultRandom(),
  cardId: uuid('card_id')
    .notNull()
    .references(() => cards.id, { onDelete: 'cascade' }), // a card that is really deleted (delete account, a plan change) takes its rows with it
  example: text('example').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('card_examples_card').on(t.cardId)]);

// Round 5 (docs/v2/round-5.md A3, src/kai/tab*.ts): Kai's daily opener in the Kai tab. One row per learner and review
// day. An opener of an earlier day that was never answered loses its chat lines when the next one is made.
export const kaiOpeners = pgTable(
  'kai_openers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    day: text('day').notNull(), // the review day it was made for ("2026-12-05")
    kind: text('kind').notNull(), // 'fun_fact' | 'quiz' | 'praise' | 'sentence' | 'new_word'
    cardId: uuid('card_id'), // the learner's word it is about
    word: text('word'),
    answer: text('answer'), // quiz: the right meaning
    messageIds: uuid('message_ids').array().notNull().default([]), // its lines in kai_messages
    answeredAt: timestamp('answered_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    // Kai chat step 1 (the daily note, src/kai/note.ts). kind 'note' = a small new thing about a learned word.
    noteKind: text('note_kind'), // 'partner' | 'close_word' | 'origin' | … | 'safe' (NOTE_KINDS)
    asks: boolean('asks').notNull().default(false), // the note asks for a sentence with its word
    readAt: timestamp('read_at', { withTimezone: true }), // the Kai tab was opened while this message was there
    check: jsonb('check').$type<{ verdict: 'pass' | 'rewritten' | 'fallback'; tries: number; model: string | null; problem?: string }>(), // the fact check's result
    secondWord: text('second_word'), // the new word a note taught (a partner, an opposite, a close word)
    learned: integer('learned'), // the learner's learned-word count when it was made (the praise steps)
    // Part B, the good stop (src/kai/stop.ts): the learner's turns after this message. null = the talk left the note
    // (a card's Kai button, Add a word, Make a deck, a level message): not counted any more that day.
    turns: integer('turns').default(0),
    replaced: uuid('replaced').array().notNull().default([]), // the chat lines of an earlier, never-read message that left when this one was saved
    note: jsonb('note').$type<{ example: { text: string; translation: string } | null; second: { word: string; translation: string; example: string; exampleTranslation: string } | null; about: { text: string; translation: string } | null }>(), // the checked extras of a note
  },
  (t) => [uniqueIndex('kai_openers_user_day').on(t.userId, t.day)],
);

// Round 5 (A6): what learners do in the Kai tab, counted. Read with scripts/kai-events.ts.
export const kaiEvents = pgTable(
  'kai_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    name: text('name').notNull(), // tab_opened · opener_shown · opener_answered · word_added · deck_made
    details: jsonb('details').$type<Record<string, string | number | boolean>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('kai_events_name_time').on(t.name, t.createdAt), index('kai_events_user').on(t.userId)],
);

// A message of Kai that a learner reported in the app (Android; Google Play asks for it). Read with scripts/reports.ts.
export const messageReports = pgTable(
  'message_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    chat: text('chat').notNull(), // 'onboarding' | 'kai_tab' | 'make_sentence'
    text: text('text').notNull(), // Kai's line, as the app had it (not an id: an unread line can leave kai_messages later)
    translation: text('translation'), // its translation, when it had one
    reason: text('reason').notNull(), // 'offensive' | 'sexual' | 'wrong' | 'other'
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('message_reports_user_time').on(t.userId, t.createdAt), index('message_reports_time').on(t.createdAt)],
);
