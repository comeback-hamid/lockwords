import createClient from 'openapi-fetch';
import { Refused } from './refused';

import type { CheckResult, KaiNotice, NoticeLine, ReviewHome, Round } from '@/review/types';

import type { components, paths } from './schema';

export type Me = components['schemas']['Me'];
export type WordTest = components['schemas']['WordTest'];
export type Estimate = components['schemas']['Estimate'];
export type TestAnswers = components['schemas']['TestAnswers'];
export type TestPage = 'A' | 'B' | 'C' | 'D';
export type LanguageCheck = components['schemas']['LanguageCheckResult'];
export type Profile = components['schemas']['Profile'];
export type Deck = components['schemas']['Deck'];
export type ProfileChat = components['schemas']['ProfileChat'];
export type ReviewCard = components['schemas']['ReviewCard'];
export type WidgetPlan = components['schemas']['WidgetPlan'];
export type NotificationWords = components['schemas']['NotificationWords'];
export type SwipeResult = components['schemas']['SwipeResult'];
export type ReviewSummary = components['schemas']['ReviewSummary'];
export type Plan = components['schemas']['Plan'];
export type PlanDeck = components['schemas']['PlanDeck'];
export type Memory = components['schemas']['Memory'];
export type ProfileView = components['schemas']['ProfileView'];
export type UseItResult = components['schemas']['UseItResult'];
export type KaiReply = components['schemas']['KaiReply'];
export type KaiStep = components['schemas']['KaiReplyRequest']['step'];
export type HardWord = components['schemas']['HardWords']['words'][number];
// V2 swipe names: right = Got it, left = Hard, up = Too easy.
export type Direction = 'got_it' | 'hard' | 'too_easy';
export type KaiChat = components['schemas']['KaiChat'];
export type KaiMessage = components['schemas']['KaiMessage'];
export type KaiTurn = components['schemas']['KaiTurn'];
export type KaiWord = components['schemas']['KaiWord'];
export type KaiAddedWord = components['schemas']['KaiAddedWord'];
export type KaiAddedWords = components['schemas']['KaiAddedWords'];
export type ChatDeck = components['schemas']['KaiChatDeck'];
export type KaiChoice = components['schemas']['KaiChoice'];
export type KaiPlanChanged = NonNullable<KaiMessage['planChanged']>;
export type KaiPlanChangeState = components['schemas']['KaiPlanChange']['state'];
export type PlanStatus = components['schemas']['PlanStatus'];
export type KaiOnboardingReply = components['schemas']['KaiOnboardingReply'];
export type KaiOnboardingTurn = components['schemas']['KaiOnboardingRequest']['turns'][number];
// A Kai turn can fail in two ways the screen treats differently, so it does not throw.
export type KaiTurnResult = { ok: true; turn: KaiTurn } | { ok: false; error: 'too_many_messages' | 'failed' };
// Round 5, the Kai tab (docs/v2/contract.md 13).
export type KaiOpener = components['schemas']['KaiOpener'];
export type KaiAsked = NonNullable<components['schemas']['KaiTurnRequest']['asked']>;
export type KaiSentenceReview = components['schemas']['KaiSentenceReview'];
export type KaiDot = components['schemas']['KaiDot'];

type Options = { baseUrl: string; getToken(): Promise<string | null>; fetch?: typeof fetch; deckPollMs?: number };

const PICTURES_WAIT_MS = 120_000; // one picture sheet takes 20 to 30 seconds; the server gives it 90
const DECK_WAIT_MS = 180_000; // the server gives a deck job 3 minutes
const KAI_RETRIES = 1; // a Kai turn whose AI call failed is asked once more by itself
const KAI_RETRY_MS = 1_500;

// The one place the app talks to our server. Types come from the server's OpenAPI file (npm run api:gen).
export function createApi({ baseUrl, getToken, fetch: customFetch, deckPollMs = 2000 }: Options) {
  const client = createClient<paths>({ baseUrl, fetch: customFetch });
  client.use({
    async onRequest({ request }) {
      const token = await getToken();
      if (token) request.headers.set('Authorization', `Bearer ${token}`);
      // The server counts review days on the learner's clock (a day starts at 04:00 there).
      request.headers.set('X-Time-Zone', Intl.DateTimeFormat().resolvedOptions().timeZone);
      // V3 batch 3: this app knows Spell it and Make a sentence, so the server may put them in the round.
      request.headers.set('X-Practice', '3');
      return request;
    },
  });
  // Turns "no data" (network error, 4xx, 5xx) into a thrown error so callers have one failure path.
  const unwrap = <T>(result: { data?: T }): T => {
    if (result.data === undefined) throw new Error('request failed');
    return result.data;
  };
  // The routes of round 2 are not in the server's OpenAPI file yet (stream R1 builds them at the same time), so these
  // calls name their answer themselves. Same client: same token, time zone and failure path.
  type Loose = <T = unknown>(path: string, init?: { body?: unknown }) => Promise<{ data?: T; response: Response }>;
  const round2 = client as unknown as { GET: Loose; POST: Loose };
  // One turn of the New words chat: the learner's text, `open` for Kai's opening, or an event Kai speaks about.
  async function kaiTurn(body: { text: string; noticeId?: string } | { open: true } | { event: 'deck_ready' | 'deck_pictures'; deckId: string } | { event: 'plan_changed'; changeId: string }): Promise<KaiTurnResult> {
    return postKaiTurn(body);
  }
  // One Kai turn. When the server says the AI call failed (5xx: nothing was saved, contract of POST /v1/kai/chat/turns),
  // the app asks once more by itself after a short wait, so a passing hiccup never shows "Try again" (bug of 2026-12-07).
  // A 429 or another 4xx is the answer, and a dropped connection may have reached the server, so neither is sent again.
  async function postKaiTurn(body: components['schemas']['KaiTurnRequest']): Promise<KaiTurnResult> {
    for (let attempt = 0; ; attempt++) {
      try {
        const { data, response } = await client.POST('/v1/kai/chat/turns', { body });
        if (data) return { ok: true, turn: data };
        if (response.status >= 500 && attempt < KAI_RETRIES) {
          await new Promise((done) => setTimeout(done, KAI_RETRY_MS));
          continue;
        }
        return { ok: false, error: response.status === 429 ? 'too_many_messages' : 'failed' };
      } catch {
        return { ok: false, error: 'failed' };
      }
    }
  }
  // Round 5 (contract 13b): a Kai tab turn. The turn may carry `review` (a sentence that counted).
  // Build 12 (contract 13g): this app can show several words under one Kai line, so every tab turn says `manyWords`.
  async function kaiTabTurn(body: { text: string; tab: true; asked?: KaiAsked; cardId?: string }): Promise<KaiTurnResult> {
    return postKaiTurn({ ...body, manyWords: true });
  }
  return {
    client,
    // The newest 50 messages. With `before` (a message id): the 50 before that one.
    async fetchKaiChat(before?: string): Promise<KaiChat> {
      return unwrap(await client.GET('/v1/kai/chat', before ? { params: { query: { before } } } : {}));
    },
    // `noticeId` (round 4): typed while Kai's message after a round is talked about (build 18: in the Kai tab's chat). Kai is told what the message said; on a question it is the answer.
    // Round 5: without `noticeId` the text was typed in the Kai tab (its only other caller), so it is a tab turn (`tab: true`).
    sendKaiMessage: (text: string, noticeId?: string) => (noticeId ? kaiTurn({ text, noticeId }) : kaiTabTurn({ text, tab: true })),
    openKaiChat: () => kaiTurn({ open: true }),
    // A deck Kai offered is made: Kai says so. Answered once per deck; a second call brings no messages.
    deckReady: (deckId: string) => kaiTurn({ event: 'deck_ready', deckId }),
    // The deck's pictures are done (or failed): Kai says so. Answered once per deck, like deckReady.
    deckPictures: (deckId: string) => kaiTurn({ event: 'deck_pictures', deckId }),
    // V2: a plan change Kai started ended (done or failed): Kai says so, with the "What changed" card. Answered once per change.
    planChanged: (changeId: string) => kaiTurn({ event: 'plan_changed', changeId }),
    // How a plan change is doing. The chat asks every 2 seconds while it is `working`.
    async fetchPlanChange(id: string): Promise<KaiPlanChangeState> {
      return unwrap(await client.GET('/v1/kai/plan-changes/{id}', { params: { path: { id } } })).state;
    },
    async setKaiTranslation(on: boolean): Promise<void> {
      unwrap(await client.PUT('/v1/kai/chat/translation', { body: { on } }));
    },
    // Adds the word card of one Kai message to the learner's Random Words deck. Safe to repeat.
    async addKaiWord(messageId: string): Promise<KaiAddedWord> {
      return unwrap(await client.POST('/v1/kai/chat/messages/{id}/add-word', { params: { path: { id: messageId } } }));
    },
    // Build 12 (contract 13g): "Add all" under a table of words. Every word of the line is added; safe to repeat.
    async addKaiWords(messageId: string): Promise<KaiAddedWords> {
      return unwrap(await client.POST('/v1/kai/chat/messages/{id}/add-words', { params: { path: { id: messageId } } }));
    },
    async fetchWordTest(language: string): Promise<WordTest> {
      return unwrap(await client.GET('/v1/word-test', { params: { query: { language } } }));
    },
    // After page B or C: which page comes next, or null when the test is over. The server knows the made-up words.
    async fetchNextPage(language: string, known: TestAnswers): Promise<'C' | 'D' | null> {
      return unwrap(await client.POST('/v1/word-test/next', { body: { language, known } })).next;
    },
    async fetchEstimate(language: string, known: TestAnswers): Promise<Estimate> {
      return unwrap(await client.POST('/v1/word-test/estimate', { body: { language, known } }));
    },
    async checkLanguage(name: string): Promise<LanguageCheck> {
      return unwrap(await client.POST('/v1/languages/check', { body: { name } }));
    },
    async saveChat(chat: ProfileChat): Promise<ProfileChat> {
      return unwrap(await client.PUT('/v1/profile/chat', { body: chat }));
    },
    async fetchDeckIdeas(): Promise<string[]> {
      return unwrap(await client.GET('/v1/deck-ideas')).ideas;
    },
    async proposeDeck(topic: string): Promise<Deck> {
      return unwrap(await client.POST('/v1/decks', { body: { topic } }));
    },
    // The words are made by a background job. A slow job answers "generating": read the deck again until it is done.
    async generateDeck(id: string): Promise<Deck> {
      let deck = unwrap(await client.POST('/v1/decks/{id}/generate', { params: { path: { id } } }));
      const until = Date.now() + DECK_WAIT_MS;
      while (deck.status === 'generating' && Date.now() < until) {
        await new Promise((resolve) => setTimeout(resolve, deckPollMs));
        deck = unwrap(await client.GET('/v1/decks/{id}', { params: { path: { id } } }));
      }
      if (deck.status !== 'ready') throw new Error('deck not made'); // back to proposed = the job failed
      return deck;
    },
    // The pictures are drawn after the words, by the same job. Reads the deck until that run ends (ready or failed) and
    // tells `onProgress` each new count. It gives up after `waitMs`: the deck then still says "making" and works without pictures.
    async waitForPictures(id: string, onProgress?: (ready: number) => void, waitMs = PICTURES_WAIT_MS): Promise<Deck> {
      const until = Date.now() + waitMs;
      let last = -1;
      for (;;) {
        const deck = unwrap(await client.GET('/v1/decks/{id}', { params: { path: { id } } }));
        const ready = deck.picturesReady ?? 0;
        if (ready !== last) onProgress?.((last = ready));
        if (deck.picturesStatus !== 'making' || Date.now() >= until) return deck;
        await new Promise((resolve) => setTimeout(resolve, deckPollMs));
      }
    },
    async fetchDeck(id: string): Promise<Deck> {
      return unwrap(await client.GET('/v1/decks/{id}', { params: { path: { id } } }));
    },
    // Removing answers 204 with no body. Anything else (not found, a deck still being made, no network) throws.
    async removeCard(id: string): Promise<void> {
      const { response } = await client.DELETE('/v1/cards/{id}', { params: { path: { id } } });
      if (!response.ok) throw new Error('request failed');
    },
    async removeDeck(id: string): Promise<void> {
      const { response } = await client.DELETE('/v1/decks/{id}', { params: { path: { id } } });
      if (!response.ok) throw new Error('request failed');
    },
    // Today's round. With a deck id: only that deck's cards ("Review this deck"), same rules.
    // `first`: the word tapped on the widget. It comes first; `lookOnly` on it = not due today, so it cannot be swiped.
    async fetchRound(deckId?: string, first?: string): Promise<ReviewCard[]> {
      const query = { ...(deckId ? { deckId } : {}), ...(first ? { first } : {}) };
      const round = unwrap(await client.GET('/v1/review', deckId || first ? { params: { query } } : {}));
      // This reader wants the words only: the card items, without the quick checks.
      return round.items.flatMap((i) => (i.kind === 'card' ? [i.card] : []));
    },
    // V2 review (docs/v2/contract.md, section 5).
    // Today's round as a list of items: word cards and quick checks.
    async fetchRoundItems(): Promise<Round> {
      return unwrap(await client.GET('/v1/review', {}));
    },
    // What waits today: two numbers, the deck the new words come from, and whether the widget card shows.
    async fetchReviewHome(): Promise<ReviewHome> {
      return unwrap(await client.GET('/v1/review/home'));
    },
    // A quick-check answer. `choice` null = skipped. `text` (V3 batch 3): the answer of Spell it and Make a sentence.
    async answerCheck(id: string, choice: number | null, text?: string): Promise<CheckResult> {
      const body = text === undefined ? { choice } : { choice, text };
      const { data, response } = await client.POST('/v1/checks/{id}/answer', { params: { path: { id } }, body });
      if (data === undefined) throw new Refused(response.status); // the saver needs the status (src/review/saver.ts)
      return data;
    },
    // "Learn 5 more words": a round with more new words.
    async learnMore(count: 5): Promise<Round> {
      return unwrap(await client.POST('/v1/review/more', { body: { count } }));
    },
    // Round 2 (docs/v2/round-2.md, part 6): "Continue". The next round: practice of the round before, then 5 new words.
    // Asking again before that round is finished gives the same round back.
    async nextRound(): Promise<Round> {
      return unwrap(await round2.POST<Round>('/v1/review/next'));
    },
    // Round 2, part 7: what Kai noticed about the new words (too easy, too hard). null = nothing to say.
    // Round 4 (docs/v2/contract.md 12b): this app asks for flow 2 (`part`: tell, ask, changed). A server from before
    // round 4 does not know `flow` and answers as in round 2 (no `part`).
    // Round 5 (contract 13b): the learner tapped "+ Add a word" or "+ Make your own deck", the app asked Kai's question
    // itself, and this is the answer. A Kai tab turn like `sendKaiMessage`.
    sendKaiAsked: (text: string, asked: KaiAsked) => kaiTabTurn({ text, tab: true, asked }),
    // Build 12 (contract 13i): the Kai button on a card opened the tab, the app showed Kai's line about the word, and
    // this is the first thing the learner says. The server saves that line with the card, and Kai knows the word.
    sendKaiAboutCard: (text: string, cardId: string) => kaiTabTurn({ text, tab: true, cardId }),
    // Round 5 (contract 13a): the day's opener, each time the Kai tab opens.
    async fetchKaiOpener(): Promise<KaiOpener> {
      return unwrap(await client.POST('/v1/kai/opener'));
    },
    // Round 5 (contract 13d): whether the Kai tab has a dot. No model call.
    async fetchKaiDot(): Promise<KaiDot> {
      return unwrap(await client.GET('/v1/kai/dot'));
    },
    // Round 5 (contract 13e): counted by the server. A failure is quiet.
    async kaiTabOpened(): Promise<void> {
      try {
        await client.POST('/v1/kai/events', { body: { name: 'tab_opened' } });
      } catch {
        // not counted this time
      }
    },
    async fetchKaiNotice(): Promise<KaiNotice | null> {
      return unwrap(await round2.GET<{ notice: KaiNotice | null }>('/v1/kai/notice?flow=2')).notice;
    },
    // Round 4, flow 2: the learner's answer to Kai's message (`ok` on tell, `yes` or `no` on ask). Kai's next lines, and
    // after a yes the plan change that started. 409 = answered before.
    // `text` (build 12, contract 13i): the option as the learner saw it. With it the talk joins the one Kai chat.
    async replyKaiNotice(id: string, key: 'ok' | 'yes' | 'no', text?: string): Promise<{ lines: NoticeLine[]; planChange?: { id: string; state: string } }> {
      const { data, response } = await round2.POST<{ lines: NoticeLine[]; planChange?: { id: string; state: string } }>(`/v1/kai/notice/${encodeURIComponent(id)}/reply`, { body: text ? { key, text } : { key } });
      if (data === undefined) throw new Refused(response.status);
      return data;
    },
    // Step 1: the learner's answer to Kai's question. Kai's next lines come back and the notice is closed.
    // Answered twice: the server refuses with 409 (`notice_closed`).
    async answerKaiNotice(id: string, key: 'yes' | 'no', text?: string): Promise<NoticeLine[]> {
      const { data, response } = await round2.POST<{ lines: NoticeLine[] }>(`/v1/kai/notice/${encodeURIComponent(id)}/answer`, { body: text ? { key, text } : { key } });
      if (data === undefined) throw new Refused(response.status); // 409 = the notice is closed already (answered before)
      return data.lines;
    },
    // Step 2: the learner saw the "What changed" card. Round 4, flow 2: the learner opened the message (sent once each
    // time it is shown).
    async seenKaiNotice(id: string): Promise<void> {
      const { response } = await round2.POST(`/v1/kai/notice/${encodeURIComponent(id)}/seen`);
      if (!response.ok) throw new Error('request failed');
    },
    // The widget setup card on Review home stays closed.
    async closeWidgetCard(): Promise<void> {
      const { response } = await client.POST('/v1/widget-card/close');
      if (!response.ok) throw new Error('request failed');
    },
    // A Lockwords widget is on the phone (lock screen, home screen). The widget card on Review home then stays closed.
    async widgetAdded(kinds: ('lock' | 'home')[]): Promise<void> {
      const { response } = await client.POST('/v1/widget/added', { body: { kinds } });
      if (!response.ok) throw new Error('request failed');
    },
    // The hard words for the widget, one per 30-minute slot. The server decides the words, the order and the looks.
    async fetchWidgetPlan(): Promise<WidgetPlan> {
      return unwrap(await client.GET('/v1/widget/plan'));
    },
    // The word of the daily reminder for today and the next 6 days (src/notifications/). The server picks the words.
    async fetchNotificationWords(): Promise<NotificationWords> {
      return unwrap(await client.GET('/v1/notifications/words'));
    },
    // Brings back a word marked "I know it".
    async restoreCard(id: string): Promise<void> {
      unwrap(await client.POST('/v1/cards/{id}/restore', { params: { path: { id } } }));
    },
    async fetchSummary(): Promise<ReviewSummary> {
      return unwrap(await client.GET('/v1/review/summary'));
    },
    // Days until an Easy card comes back, by the card's stage now (0 = new … 5). The Easy label shows it before the save.
    async fetchReviewRules(): Promise<components['schemas']['ReviewRules']> {
      return unwrap(await client.GET('/v1/review/rules'));
    },
    // Takes back the last swipe of today. Throws when there is none.
    // It also takes back a quick-check answer: the answer then names that check's word as `card`.
    async undoSwipe(): Promise<ReviewCard> {
      return unwrap(await client.POST('/v1/review/undo')).card;
    },
    async swipeCard(id: string, direction: Direction): Promise<SwipeResult> {
      const { data, response } = await client.POST('/v1/cards/{id}/swipe', { params: { path: { id } }, body: { direction } });
      if (data === undefined) throw new Refused(response.status); // the saver needs the status (src/review/saver.ts)
      return data;
    },
    async fetchHardWords(): Promise<HardWord[]> {
      return unwrap(await client.GET('/v1/hard-words')).words;
    },
    // Kai reads typed text in a Kai chat: the answer to the current step, or Kai's own short lines.
    // Kai's onboarding lines in the learner's language and in the learned language (key → line).
    async fetchKaiScript(native: string, learning: string): Promise<{ native: Record<string, string>; learning: Record<string, string> }> {
      return unwrap(await client.GET('/v1/kai/script', { params: { query: { native, learning } } }));
    },
    // chat: "target" when Kai speaks the learned language in this chat; Kai's lines then come with translations.
    async kaiReply(step: KaiStep, text: string, options: string[], chat?: 'target'): Promise<KaiReply> {
      return unwrap(await client.POST('/v1/kai/reply', { body: { step, text, options, ...(chat ? { chat } : {}) } }));
    },
    // A question about the word, after a Use it sentence. It never changes the word's level.
    async askAboutWord(id: string, question: string, sentence?: string): Promise<{ lines: string[]; translations?: string[] }> {
      return unwrap(await client.POST('/v1/cards/{id}/ask', { params: { path: { id } }, body: { question, sentence } }));
    },
    // The mic in the chat box: a short recording (base64) comes back as text. The server keeps nothing.
    async transcribe(audio: string, format: 'm4a' | 'mp4' | 'webm' | 'wav' | '3gp' | 'ogg'): Promise<string> {
      return unwrap(await client.POST('/v1/transcribe', { body: { audio, format } })).text;
    },
    // Kai's fixed lines of the Use it chat, in the language Kai speaks with this learner (with a translation when
    // that is the language they learn).
    async fetchUseItScript(): Promise<components['schemas']['UseItScript']> {
      return unwrap(await client.GET('/v1/kai/use-it-script'));
    },
    async useIt(id: string, sentence: string): Promise<UseItResult> {
      return unwrap(await client.POST('/v1/cards/{id}/use-it', { params: { path: { id } }, body: { sentence } }));
    },
    async saveProfile(profile: Profile): Promise<Profile> {
      return unwrap(await client.PUT('/v1/profile', { body: profile }));
    },
    // V2 onboarding: one turn of Kai's questions. The app sends the questions and answers so far; Kai sends the
    // next question, or says it is done and gives the answers it read.
    async kaiOnboarding(turns: KaiOnboardingTurn[]): Promise<KaiOnboardingReply> {
      return unwrap(await client.POST('/v1/kai/onboarding', { body: { turns } }));
    },
    // V2, the Decks tab: the learner's plan. null = no plan was asked for yet.
    async fetchPlan(): Promise<Plan | null> {
      const { data, response } = await client.GET('/v1/plan');
      if (data) return data;
      if (response.status === 404) return null;
      throw new Error('request failed');
    },
    // The new order: every plan and own deck once, no single-word deck. A started deck cannot move (the call throws).
    async savePlanOrder(deckIds: string[]): Promise<Plan> {
      return unwrap(await client.PUT('/v1/plan/order', { body: { deckIds } }));
    },
    async removePlanDeck(id: string): Promise<Plan> {
      return unwrap(await client.DELETE('/v1/plan/decks/{id}', { params: { path: { id } } }));
    },
    // A learner with no plan yet (from before V2): ask for one, then read the status every second until it is ready.
    async startPlan(): Promise<components['schemas']['PlanStatus']> {
      return unwrap(await client.POST('/v1/plan', { params: { query: { with: 'level' } } }));
    },
    // `with: 'level'`: this app shows the step "Checking the words fit your level" (round 3). Older builds never ask.
    async fetchPlanStatus(): Promise<components['schemas']['PlanStatus']> {
      return unwrap(await client.GET('/v1/plan/status', { params: { query: { with: 'level' } } }));
    },
    // V2, the Profile tab.
    async fetchProfile(): Promise<ProfileView> {
      return unwrap(await client.GET('/v1/profile'));
    },
    async fetchMemory(): Promise<Memory> {
      return unwrap(await client.GET('/v1/memory'));
    },
    async saveWordsPerDay(wordsPerDay: 5 | 10 | 15 | 20): Promise<ProfileView> {
      return unwrap(await client.PUT('/v1/profile/words-per-day', { body: { wordsPerDay } }));
    },
    async saveAppLanguage(appLanguage: 'native' | 'target'): Promise<ProfileView> {
      return unwrap(await client.PUT('/v1/profile/app-language', { body: { appLanguage } }));
    },
    // Delete account: the server removes everything of this learner. Throws when it could not.
    async deleteMe(): Promise<void> {
      const { response } = await client.DELETE('/v1/me');
      if (response.status !== 204) throw new Error('request failed');
    },
    async fetchMe(): Promise<Me> {
      const { data, error } = await client.GET('/v1/me');
      if (!data) throw new Error(error?.error ?? 'request failed');
      return data;
    },
  };
}
