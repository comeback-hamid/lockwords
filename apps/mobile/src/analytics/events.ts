// Every analytics event of the app, with its properties (docs/events.md is the same list in words).
// Names: `object_action`, lowercase, past tense. A call site can only use a name from this file.
// NEVER put here: what a learner typed, their name, a sentence, a line of Kai, a word's text, a token or an email.
// Words and decks go as ids only. `clean` (./clean.ts) also drops such fields when an event is sent.

type PaywallSource = 'minutes_used' | 'minutes_link' | 'done_link' | 'first_round';
type Direction = 'got_it' | 'hard' | 'too_easy';
// The chat box the mic is in: the Kai tab, the onboarding chat, the Use it page, Make a sentence on a card.
export type VoicePlace = 'kai' | 'onboarding' | 'use_it' | 'sentence';

export type Events = {
  // The app itself (./watch.ts, src/api/client.ts).
  app_opened: undefined;
  app_foregrounded: undefined;
  app_backgrounded: undefined;
  screen: { route: string };
  app_error: { error_message: string; stack: string; fatal: boolean };
  server_error: { status: number; route: string; method: string };
  network_error: { route: string; method: string };
  app_update_downloaded: { update_id: string }; // an over-the-air update is ready; used at the next start (src/updates/ota.ts)

  // Onboarding.
  onboarding_language_guess: { guess: string; from: 'phone' | 'region_and_time' | 'none' }; // once, at first start
  onboarding_intro_card: { card: number };
  onboarding_app_language_pick: { pick: 'native' | 'target'; suggested: 'native' | 'target' };
  // 2026-12-14: also the app language pick, the word test (its CEFR) and the signed promise (value 'signed', never the name).
  onboarding_step_done: { step: 'learning' | 'speaks' | 'level' | 'app_language' | 'word_test' | 'goal' | 'exam' | 'language_apps' | 'would_pay' | 'promise'; value: string };
  promise_shown: undefined; // the 2-minute promise page (O9) opened
  word_test_started: { language: string };
  word_test_finished: { cefr: string; known_words: number; out_of: number; reliable: boolean; starting_fresh: boolean; fakes_ticked: number };
  profile_saved: { learning_language: string; native_language: string; level: string; cefr: string | null; known_words: number | null; goal: string; exam: string | null; daily_minutes: number; language_apps?: string; would_pay?: string };
  onboarding_kai_turn: { turn: number; done: boolean };
  onboarding_kai_answered: { question: 'name' | 'question'; how: 'tap' | 'typed' | 'voice' }; // the learner answered Kai
  onboarding_finished: undefined;
  first_round_started: { items: number };
  first_round_finished: undefined;
  // The first-round tutorial (PR #393, 2026-12-14): steps 1 to 5; `seconds` from the step showing to it being done.
  tutorial_step_shown: { step: number };
  tutorial_step_done: { step: number; seconds: number };

  // The plan (Decks tab).
  plan_started: undefined;
  plan_made: { seconds: number };
  plan_failed: { seconds: number };
  plan_order_saved: { decks: number };
  plan_deck_removed: { deck_id: string };
  plan_change_started: { change_id: string; source: 'notice' | 'kai' };
  plan_change_finished: { change_id: string; state: string };

  // Review.
  round_fetched: { source: 'today' | 'next' | 'more' | 'deck' | 'widget'; items: number; cards: number; checks: number; new_cards: number; can_continue: boolean | null };
  // b20-practice-minutes: the goal was reached (it replaced round_finished); the practice more page's two choices.
  practice_goal_reached: { minutes: number; extra: boolean; planted: number; watered: number; streak_days: number | null };
  // `changed`: on the practice more page, the learner tapped another number before the button (false = the kept pick).
  practice_more_tapped: { minutes: number; from: 'more' | 'done'; changed?: boolean };
  practice_more_shown: { left?: number }; // the practice more page opened. free-limits: `left` = free minutes left (only for a limited learner)
  free_limit_reached: { minutes_used: number; from: 'more_page' | 'practice_button' | 'done_page' | 'app_open' }; // free-limits: the out-of-minutes page showed
  upgrade_tapped: { from: 'minutes_used' | 'minutes_link' | 'done_link' }; // free-limits: a Try Pro button or link
  // paywall-v3 (names: docs/events.md, "The paywall"). `from`: which button or moment opened it.
  paywall_shown: { from: PaywallSource };
  paywall_step_shown: { step: 1 | 2; from: PaywallSource };
  paywall_continue_tapped: undefined;
  paywall_reminder_set: { on: boolean };
  paywall_trial_tapped: { product: string; trial: boolean }; // the buy button, before the store's sheet. trial: free days were offered
  trial_started: { product: string; price: number; currency: string; from: PaywallSource };
  purchase_done: { product: string; price: number; currency: string; from: PaywallSource }; // bought with no free days
  purchase_restored: { found: boolean };
  purchase_cancelled: { product: string }; // the store's sheet was closed
  purchase_failed: { product: string | null; reason: 'offline' | 'not_allowed' | 'store' | 'not_ready' | 'waiting' | 'other' }; // waiting: a parent has to approve. product null: Restore failed
  paywall_closed: { step: 1 | 2; from: PaywallSource }; // the X, with nothing bought
  practice_more_minutes_picked: { minutes: number; before: number }; // a tap on 2 · 3 · 4 that changed the pick
  // The end cards (2026-12-14), each shown and swiped once. `word_count`: the card's planted or watered words (0 on the
  // celebration); `more_chip`: the "+N more" chip shows.
  end_card_shown: { card: 'celebrate' | 'planted' | 'watered'; index: number; of: number; word_count: number; more_chip: boolean; day_one: boolean; streak_days: number | null };
  end_card_swiped: { card: 'celebrate' | 'planted' | 'watered'; index: number; of: number };
  // The word info line on the card back, once per card per app run (`parts`: how many parts the line has).
  word_info_seen: { card_id: string; parts: number; level: string | null };
  practice_stopped_today: { minutes: number };
  card_swiped: { card_id: string; direction: Direction; stage: number; stage_before?: number; kind?: 'new' | 'review'; again: boolean; replaced: boolean };
  swipe_undone: { card_id: string };
  check_answered: { check_id: string; result: 'right' | 'wrong' | 'skip'; stage: number; typed: boolean; type?: 'gap' | 'meaning' | 'spell' | 'sentence'; card_id?: string };
  sentence_made: { card_id: string; good: boolean; moved_up: boolean; stage: number };
  word_question_asked: { card_id: string };
  card_restored: { card_id: string };
  card_removed: { card_id: string };

  // Kai.
  kai_tab_opened: undefined;
  kai_opener_loaded: { kind: string | null; answered: boolean | null; note_kind?: string | null };
  // Kai chat step 1 (2026-12-14): the Kai tab showed today's note (once per note); the dot was put on the Kai tab.
  kai_note_shown: { note_kind: string | null; asks: boolean };
  kai_dot_shown: { why: 'note' | 'notice' };
  // Part B of Kai chat step 1: how = a tapped option, typed text or (2026-12-15) text the mic wrote; option_kind = the tapped option's kind; turn = the turn's number after the day's note.
  kai_message_sent: { where: 'tab' | 'notice' | 'add_word' | 'make_deck' | 'card'; ok: boolean; error: string | null; card_id?: string; how?: 'tap' | 'typed' | 'voice'; option_kind?: string; turn?: number };
  kai_sentence_judged: { good: boolean; counted: boolean }; // Kai judged a sentence the learner wrote in the Kai tab
  kai_chat_closed: { turns: number | null }; // Kai closed the talk after the note (one option: "Keep going")
  kai_chat_went_on: undefined; // the learner tapped "Keep going"
  kai_notice_shown: { notice_id: string; kind?: 'easy' | 'hard' | 'fit'; first_round?: boolean }; // b20: kind and first_round of the message read
  kai_notice_answered: { notice_id: string; answer: 'ok' | 'yes' | 'no' };
  kai_translation_set: { on: boolean };

  // The mic in a chat box (2026-12-15). Never what was said. `seconds`: how long the server took to write it.
  voice_started: { where: VoicePlace };
  voice_written: { where: VoicePlace; seconds: number };
  voice_cancelled: { where: VoicePlace };
  voice_failed: { where: VoicePlace; reason: 'no_permission' | 'no_mic' | 'not_recorded' | 'heard_nothing' | 'not_written' };

  // Decks and words.
  deck_asked: { deck_id: string };
  deck_ready: { deck_id: string; word_count: number; seconds: number };
  deck_failed: { deck_id: string; seconds: number };
  deck_pictures_done: { deck_id: string; status: string; pictures: number; seconds: number };
  deck_removed: { deck_id: string };
  word_added: { source: 'kai'; count: number; already: number; deck_id: string | null };

  // Widget.
  widget_added: { lock: boolean; home: boolean };
  widget_card_closed: undefined;
  widget_tapped: undefined;

  // My plan and the deck page (b20-practice-tab-names): the floating Practice button.
  practice_button_tapped: { from: 'plan' | 'deck' };
  plan_tab_opened: { decks: number | null }; // each time My plan shows (null: no plan read yet)
  plan_deck_tapped: { deck_id: string; position: number; kind: 'plan' | 'own' | 'random'; state: 'skeleton' | 'preparing' | 'ready'; started: boolean };
  plan_add_deck_tapped: undefined; // "Add your own deck" 

  // Profile.
  practice_minutes_set: { daily_minutes: number }; // changed on Profile (onboarding sends it in profile_saved) // b20-practice-minutes
  app_language_set: { choice: 'native' | 'target' };
  sounds_set: { on: boolean };
  account_deleted: undefined;

  // Log in (openspec login-apple-google-email). No email, no name, no token.
  login_page_shown: { from: 'welcome' | 'profile' | 'after_purchase' | 'daily_ask' };
  login_started: { method: 'apple' | 'google' | 'email' };
  login_done: { method: 'apple' | 'google' | 'email'; result: 'linked' | 'switched' };
  login_failed: { method: 'apple' | 'google' | 'email'; reason: 'cancelled' | 'network' | 'code_wrong' | 'too_many' | 'email_bad' | 'not_ready' | 'other' };
  login_ask_shown: { from: 'after_purchase' | 'daily_ask' };
  login_ask_answered: { from: 'after_purchase' | 'daily_ask'; answer: 'log_in' | 'not_now' };
  logged_out: undefined;

  // Built later by other work (notifications, the App Store review prompt). The names are fixed now, so that work
  // only calls `track`.
  notification_permission_asked: undefined;
  notification_permission_answered: { granted: boolean };
  notification_scheduled: { kind: string; in_hours?: number };
  notification_opened: { kind: string };
  review_prompt_shown: { reason: 'first_round' | 'day_one_again' | 'regular' };
};

export type EventName = keyof Events;
// An event with no properties is called with its name only, and so may one whose properties are all optional.
export type PropsOf<E extends EventName> = Events[E] extends undefined ? [] : object extends Events[E] ? [props?: Events[E]] : [props: Events[E]];
export type Track = <E extends EventName>(event: E, ...props: PropsOf<E>) => void;

// What we keep about a person (docs/events.md, "Person properties"). No name, no email.
export type Person = {
  learning_language?: string;
  native_language?: string;
  level?: string;
  cefr?: string | null;
  goal?: string;
  daily_minutes?: number; // b20-practice-minutes
  plan?: 'free' | 'trial' | 'pro'; // free-limits (GET /v1/access)
  language_apps?: string; // onboarding: none, one, two_or_three, four_or_more
  would_pay?: string; // onboarding: yes, maybe, already_pays, no
  app_language?: string;
  app_language_choice?: 'native' | 'target' | null;
  app_version?: string | null;
  app_build?: string | null;
  platform?: string;
  has_widget?: boolean;
  $internal_or_test_user?: boolean; // a phone of our team, or a simulator (./team.ts); PostHog's own name for it
  update_id?: string | null; // the over-the-air update running now (src/updates/ota.ts)
  update_channel?: string | null; // preview or production
  update_embedded?: boolean; // true = the code built into the app
};
