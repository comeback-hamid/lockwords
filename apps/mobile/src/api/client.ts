import createClient from 'openapi-fetch';

import { sample } from '@/review/sample';
import type { CheckResult, ReviewHome, Round } from '@/review/types';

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
export type SwipeResult = components['schemas']['SwipeResult'];
export type ReviewSummary = components['schemas']['ReviewSummary'];
export type Progress = components['schemas']['Progress'];
export type DeckSummary = components['schemas']['DeckSummary'];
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
export type ChatDeck = components['schemas']['KaiChatDeck'];
// A Kai turn can fail in two ways the screen treats differently, so it does not throw.
export type KaiTurnResult = { ok: true; turn: KaiTurn } | { ok: false; error: 'too_many_messages' | 'failed' };

// A dev build started with EXPO_PUBLIC_REVIEW_SAMPLE=1 shows the V2 review screens on sample data (src/review/sample.ts),
// for a server that does not have stream B2's routes yet. Never in a release build. TODO(B2): remove with the sample.
const reviewSample = __DEV__ && process.env.EXPO_PUBLIC_REVIEW_SAMPLE === '1';

type Options = { baseUrl: string; getToken(): Promise<string | null>; fetch?: typeof fetch; deckPollMs?: number };

const PICTURES_WAIT_MS = 120_000; // one picture sheet takes 20 to 30 seconds; the server gives it 90
const DECK_WAIT_MS = 180_000; // the server gives a deck job 3 minutes

// The one place the app talks to our server. Types come from the server's OpenAPI file (npm run api:gen).
export function createApi({ baseUrl, getToken, fetch: customFetch, deckPollMs = 2000 }: Options) {
  const client = createClient<paths>({ baseUrl, fetch: customFetch });
  client.use({
    async onRequest({ request }) {
      const token = await getToken();
      if (token) request.headers.set('Authorization', `Bearer ${token}`);
      // The server counts review days on the learner's clock (a day starts at 04:00 there).
      request.headers.set('X-Time-Zone', Intl.DateTimeFormat().resolvedOptions().timeZone);
      return request;
    },
  });
  // Turns "no data" (network error, 4xx, 5xx) into a thrown error so callers have one failure path.
  const unwrap = <T>(result: { data?: T }): T => {
    if (result.data === undefined) throw new Error('request failed');
    return result.data;
  };
  // Routes that are not in the OpenAPI file yet (V2 review, stream B2).
  type LooseCall = (path: string, init?: { body?: unknown }) => Promise<{ data?: unknown; response: Response }>;
  const loose = client as unknown as { GET: LooseCall; POST: LooseCall };
  // One turn of the New words chat: the learner's text, `open` for Kai's opening, or an event Kai speaks about.
  async function kaiTurn(body: { text: string } | { open: true } | { event: 'deck_ready' | 'deck_pictures'; deckId: string }): Promise<KaiTurnResult> {
    try {
      const { data, response } = await client.POST('/v1/kai/chat/turns', { body });
      if (data) return { ok: true, turn: data };
      return { ok: false, error: response.status === 429 ? 'too_many_messages' : 'failed' };
    } catch {
      return { ok: false, error: 'failed' };
    }
  }
  return {
    client,
    // The newest 50 messages. With `before` (a message id): the 50 before that one.
    async fetchKaiChat(before?: string): Promise<KaiChat> {
      return unwrap(await client.GET('/v1/kai/chat', before ? { params: { query: { before } } } : {}));
    },
    sendKaiMessage: (text: string) => kaiTurn({ text }),
    openKaiChat: () => kaiTurn({ open: true }),
    // A deck Kai offered is made: Kai says so. Answered once per deck; a second call brings no messages.
    deckReady: (deckId: string) => kaiTurn({ event: 'deck_ready', deckId }),
    // The deck's pictures are done (or failed): Kai says so. Answered once per deck, like deckReady.
    deckPictures: (deckId: string) => kaiTurn({ event: 'deck_pictures', deckId }),
    async setKaiTranslation(on: boolean): Promise<void> {
      unwrap(await client.PUT('/v1/kai/chat/translation', { body: { on } }));
    },
    // Adds the word card of one Kai message to the learner's Random Words deck. Safe to repeat.
    async addKaiWord(messageId: string): Promise<KaiAddedWord> {
      return unwrap(await client.POST('/v1/kai/chat/messages/{id}/add-word', { params: { path: { id: messageId } } }));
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
      const round = unwrap(await client.GET('/v1/review', deckId || first ? { params: { query } } : {})) as { cards?: ReviewCard[]; items?: Round['items'] };
      // The V2 server answers with items (cards and quick checks); this reader wants the cards only.
      return round.cards ?? (round.items ?? []).flatMap((i) => (i.kind === 'card' ? [i.card] : []));
    },
    // V2 review (docs/v2/contract.md, section 5). TODO(B2): typed calls once the routes are in the OpenAPI file.
    // Today's round as a list of items: word cards and quick checks.
    async fetchRoundItems(): Promise<Round> {
      if (reviewSample) return sample.round();
      const round = unwrap(await client.GET('/v1/review', {})) as { cards?: ReviewCard[]; items?: Round['items']; canLearnMore?: boolean };
      return { items: round.items ?? (round.cards ?? []).map((card) => ({ kind: 'card' as const, card })), canLearnMore: round.canLearnMore ?? false };
    },
    // What waits today: two numbers, the deck the new words come from, and whether the widget card shows.
    async fetchReviewHome(): Promise<ReviewHome> {
      if (reviewSample) return sample.home();
      return unwrap(await loose.GET('/v1/review/home')) as ReviewHome;
    },
    // A quick-check answer. `choice` null = skipped.
    async answerCheck(id: string, choice: number | null): Promise<CheckResult> {
      if (reviewSample) return sample.answer(id, choice);
      return unwrap(await loose.POST(`/v1/checks/${encodeURIComponent(id)}/answer`, { body: { choice } })) as CheckResult;
    },
    // "Learn 5 more words": a round with more new words.
    async learnMore(count: number): Promise<Round> {
      if (reviewSample) return sample.more(count);
      return unwrap(await loose.POST('/v1/review/more', { body: { count } })) as Round;
    },
    // The widget setup card on Review home stays closed.
    async closeWidgetCard(): Promise<void> {
      if (reviewSample) return sample.closeWidgetCard();
      const { response } = await loose.POST('/v1/widget-card/close');
      if (!response.ok) throw new Error('request failed');
    },
    // The hard words for the widget, one per 30-minute slot. The server decides the words, the order and the looks.
    async fetchWidgetPlan(): Promise<WidgetPlan> {
      return unwrap(await client.GET('/v1/widget/plan'));
    },
    async fetchProgress(): Promise<Progress> {
      return unwrap(await client.GET('/v1/progress'));
    },
    async fetchDecks(): Promise<DeckSummary[]> {
      return unwrap(await client.GET('/v1/decks')).decks;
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
    async undoSwipe(): Promise<ReviewCard> {
      if (reviewSample) return sample.undo();
      // After a quick-check answer was taken back there may be no card in the answer.
      return (unwrap(await client.POST('/v1/review/undo')) as { card: ReviewCard }).card;
    },
    async swipeCard(id: string, direction: Direction): Promise<SwipeResult> {
      if (reviewSample) return sample.swipe(id, direction);
      return unwrap(await client.POST('/v1/cards/{id}/swipe', { params: { path: { id } }, body: { direction: direction as never } }));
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
    async fetchMe(): Promise<Me> {
      const { data, error } = await client.GET('/v1/me');
      if (!data) throw new Error(error?.error ?? 'request failed');
      return data;
    },
  };
}
