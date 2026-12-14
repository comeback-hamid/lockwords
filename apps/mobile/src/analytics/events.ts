// Every analytics event of the app, with its properties (docs/events.md is the same list in words).
// Names: `object_action`, lowercase, past tense. A call site can only use a name from this file.
// NEVER put here: what a learner typed, their name, a sentence, a line of Kai, a word's text, a token or an email.
// Words and decks go as ids only. `clean` (./clean.ts) also drops such fields when an event is sent.

type Direction = 'got_it' | 'hard' | 'too_easy';

export type Events = {
  // The app itself (./watch.ts, src/api/client.ts).
  app_opened: undefined;
  app_foregrounded: undefined;
  app_backgrounded: undefined;
  screen: { route: string };
  app_error: { error_message: string; stack: string; fatal: boolean };
  server_error: { status: number; route: string; method: string };
  network_error: { route: string; method: string };

  // Onboarding.
  onboarding_language_guess: { guess: string; from: 'phone' | 'region_and_time' | 'none' }; // once, at first start
  onboarding_intro_card: { card: number };
  onboarding_app_language_pick: { pick: 'native' | 'target'; suggested: 'native' | 'target' };
  onboarding_step_done: { step: 'learning' | 'speaks' | 'level' | 'goal' | 'exam'; value: string };
  word_test_started: { language: string };
  word_test_finished: { cefr: string; known_words: number; out_of: number; reliable: boolean; starting_fresh: boolean; fakes_ticked: number };
  profile_saved: { learning_language: string; native_language: string; level: string; cefr: string | null; known_words: number | null; goal: string; exam: string | null; daily_minutes: number };
  onboarding_kai_turn: { turn: number; done: boolean };
  onboarding_finished: undefined;
  first_round_started: { items: number };
  first_round_finished: undefined;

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
  practice_more_tapped: { minutes: number; from: 'more' | 'done' };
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
  kai_message_sent: { where: 'tab' | 'notice' | 'add_word' | 'make_deck' | 'card'; ok: boolean; error: string | null; card_id?: string };
  kai_notice_shown: { notice_id: string; kind?: 'easy' | 'hard' | 'fit'; first_round?: boolean }; // b20: kind and first_round of the message read
  kai_notice_answered: { notice_id: string; answer: 'ok' | 'yes' | 'no' };
  kai_translation_set: { on: boolean };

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

  // Profile.
  practice_minutes_set: { daily_minutes: number }; // changed on Profile (onboarding sends it in profile_saved) // b20-practice-minutes
  app_language_set: { choice: 'native' | 'target' };
  sounds_set: { on: boolean };
  account_deleted: undefined;

  // Built later by other work (notifications, the App Store review prompt). The names are fixed now, so that work
  // only calls `track`.
  notification_permission_asked: undefined;
  notification_permission_answered: { granted: boolean };
  notification_scheduled: { kind: string; in_hours?: number };
  notification_opened: { kind: string };
  review_prompt_shown: { reason: 'first_round' | 'day_one_again' | 'regular' };
};

export type EventName = keyof Events;
// An event with no properties is called with its name only.
export type PropsOf<E extends EventName> = Events[E] extends undefined ? [] : [props: Events[E]];
export type Track = <E extends EventName>(event: E, ...props: PropsOf<E>) => void;

// What we keep about a person (docs/events.md, "Person properties"). No name, no email.
export type Person = {
  learning_language?: string;
  native_language?: string;
  level?: string;
  cefr?: string | null;
  goal?: string;
  daily_minutes?: number; // b20-practice-minutes
  app_language?: string;
  app_language_choice?: 'native' | 'target' | null;
  app_version?: string | null;
  app_build?: string | null;
  platform?: string;
  has_widget?: boolean;
};
