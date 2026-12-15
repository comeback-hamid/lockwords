import { useFocusEffect, useRouter } from 'expo-router';
import { Fragment, useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import type { ChatDeck, KaiAsked, KaiChoice, KaiTurnResult } from '@/api/client';
import { api } from '@/auth/boot';
import { useMe } from '@/auth/me-store';
import { Text } from '@/components/app-text';
import { ChatBubble, TypingBubble } from '@/components/chat/chat-bubble';
import { Composer } from '@/components/chat/composer';
import { avoidKeyboard, chatMessagesGrow, chatScrollProps, closeKeyboard, scrollChatToEnd, useScrollToEndOnKeyboard } from '@/components/chat/keyboard';
import { useTimedCount } from '@/components/chat/deck-card';
import { DeckIdeas } from '@/components/chat/deck-ideas';
import { KaiHeader } from '@/components/chat/kai-header';
import { ReplyOptions } from '@/components/chat/reply-options';
import { RiseIn } from '@/components/chat/rise-in';
import { TranslationToggle } from '@/components/chat/translation-toggle';
import { useTranslation } from '@/components/chat/use-translation';
import { LoadError } from '@/components/load-state';
import { play, prepareSounds, tap } from '@/feel';
import { inFront } from '@/feel/in-front';
import { getLanguage, useT } from '@/i18n';
import { hasPendingAsk, takePendingAsk } from '@/new-words/pending';
import { kaiLine, loadKaiLines } from '@/kai-tab/own-lines';
import { asChoices, CHANGE_MISSES, CHANGE_POLL_MS, CHANGE_WAIT_MS, optionLabel, pendingChange } from '@/new-words/plan-change';
import { PlanChangeCard } from '@/new-words/plan-change-card';
import { useDeckPictures } from '@/new-words/pictures';
import { MAKE_FAILED, newWordsKaiState, OOPS_MS, newestCards, pendingDeck, QUIET_MS, REVIEW_DELAY_MS, SLEEP_MS, TOO_MANY, TOP_PX, typingMs, withDeckStatus, withLine, withOlder, type Line } from '@/new-words/chat';
import { showReviewDot, useReviewDot } from '@/review/dot';
import { loadKaiNotice, useKaiNotice } from '@/review/kai-notice';
import { ProfileButton } from '@/kai-tab/profile-button';
import { takeSpokenSend } from '@/components/chat/spoken-send';
import { nextKaiSend } from '@/kai-tab/sent';
import { dayLabels } from '@/kai-tab/day-label';
import { NoticeLine } from '@/kai-tab/notice-line';
import { useNoticeTalk } from '@/kai-tab/notice-talk';
import { cardChips, type Chip } from '@/kai-tab/card-chips';
import { MadeDeckCard } from '@/kai-tab/made-deck-card';
import { kaiNoteRead, noteShown } from '@/kai-tab/dot';
import { withOpener } from '@/kai-tab/opener';
import { ReviewLine } from '@/kai-tab/review-line';
import { takePreloadedChat, takePreloadedOpener } from '@/kai-tab/preload';
import { takeKaiStart, type KaiWordInfo } from '@/kai-tab/start';
import { WordTable } from '@/kai-tab/word-table';
import { WordChip } from '@/kai-tab/word-chip';
import { WordAdd } from '@/kai-tab/word-add';
import { colors, layout, radius, space, type } from '@/theme/theme';

// Kai's lines that still wait behind a typing bubble, and what comes after the last one.
// keepOptions: a line the app adds by itself (making a deck failed) leaves the options as they are.
// changeId: the turn started a plan change; after the last line the chat waits for it.
// after: called once the last line is on screen (Kai's message after a round is then read).
type Coming = { lines: Line[]; options: KaiChoice[]; action: 'review' | null; keepOptions?: boolean; changeId?: string; after?: () => void };
const NONE: Coming = { lines: [], options: [], action: null };
// A new Kai bubble: a light tap and a pop, to take attention (Hamid, 2026-12-13, build 23; it was a soft tap, not felt).
// None while the app is not on screen.
function kaiLineFelt() {
  if (!inFront()) return;
  tap('light');
  play('pop');
}
const KEEP_PLACE = { minIndexForVisible: 0 };
let localId = 0;
const OWN_LINES_WAIT_MS = 1500;
const LOCAL = 'local-'; // a line the app made itself; the server does not know its id
const local = (from: Line['from'], text: string, tapped = false, translation: string | null = null): Line => ({ id: `${LOCAL}${localId++}`, from, text, translation, tapped });

// The Kai tab (round 5, Figma KT1 to KT4): one long chat with Kai that keeps its history. Profile is the round button
// at the top right. The chat itself is the V1 New words chat (Figma N1, N1b, N8): Kai's lines come from the server.
// V2 (stream H): it opens with four options (K1), every option shows in one language only, and Kai can change the
// plan (K5): the chat waits for the change, then Kai says what changed with a card and "Show my plan".
// Build 18 (Hamid, 2026-12-09, items 114 and 116): Kai's message after a round is said here, in the chat
// (`useNoticeTalk`; it was a page of its own). And when the app sends the learner here (Add your own deck, Kai's
// message, the card's Kai button), Kai types first: the dots, then one line with a pop and a soft tap, then the options.
export default function KaiChatScreen() {
  const t = useT();
  const router = useRouter();
  const me = useMe();
  const reviewDot = useReviewDot();
  // Kai's message after a round (round 4) waits: a line on top of the chat. "Show message": Kai says it in the chat.
  const notice = useKaiNotice();
  // Batch 0 (G27): the chat read ahead by the tabs (`preloadKai`) shows at once; the tab reads it itself only without one.
  const [preloaded] = useState(() => takePreloadedChat());
  const [load, setLoad] = useState<'loading' | 'error' | 'ready'>(preloaded ? 'ready' : 'loading');
  const [attempt, setAttempt] = useState(0);
  const [lines, setLines] = useState<Line[]>(() => preloaded?.messages ?? []);
  const [coming, setComing] = useState<Coming>(NONE);
  const [options, setOptions] = useState<KaiChoice[]>(() => (preloaded ? asChoices(preloaded.choices, preloaded.options) : []));
  // The four things the chat offers (K1). They show when the chat opens and Kai's newest line has no options of its own.
  const [menu, setMenu] = useState<KaiChoice[]>(() => preloaded?.menu ?? []);
  const [menuOn, setMenuOn] = useState(true);
  // A plan change that is running on the server: Kai works, nothing can be sent.
  const [changing, setChanging] = useState<string | null>(null);
  const toldChanges = useRef(new Set<string>());
  const [busy, setBusy] = useState(false); // waiting for the server
  // Round 5: the app asked Kai's question itself ("Add your own deck" on Decks); the next text answers it.
  const asked = useRef<KaiAsked | null>(null);
  // Build 12 (contract 13i): the Kai button on a card opened the tab; the next text goes to Kai with that card.
  const aboutCard = useRef<string | null>(null);
  const askLine = useRef<string | null>(null); // the line of that question, while it is the newest
  // Round 5: a sentence that counted as a review, shown under the last Kai line of its turn (line id → word).
  const [reviews, setReviews] = useState<Record<string, string>>({});
  // Figma A6: the word chip under Kai's line about a card's word. These are the app's own lines, by line id; the
  // server's lines about a card bring theirs (`cardChips`).
  const [chips, setChips] = useState<Record<string, Chip>>({});
  const [greeting, setGreeting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null); // the text of a turn that did not go through
  const [draft, setDraft] = useState({ key: 0, text: '' }); // a new key puts `text` back in the composer
  const translation = useTranslation(); // the same switch as the onboarding chat
  const startTranslation = translation.start;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToEndOnKeyboard(scroll);
  // Decks (Figma N2–N5): the deck being made now, how Kai feels about the last one, and the decks Kai was asked to speak about.
  const [making, setMaking] = useState<ChatDeck | null>(null);
  const [celebrate, setCelebrate] = useState(0); // 0 = no; a new number plays it again (a deck is ready, a word was added)
  // Round 5 (A5, "a clear result"): a deck Kai just made stays in view. The chat scrolls to its card and stops there,
  // also when Kai's lines and buttons come in under it (with the keyboard up they pushed it above the chat: found on the
  // simulator, 2026-12-06). Anything the learner does next lets the chat follow the newest line again.
  const [pinDeck, setPinDeck] = useState<string | null>(null);
  const [pinY, setPinY] = useState<number | null>(null);
  const unpin = useCallback(() => {
    setPinDeck(null);
    setPinY(null);
  }, []);
  const madeWords = useTimedCount(making !== null, making?.wordCount ?? 10);
  const told = useRef(new Set<string>());
  const shown = useRef<Line[]>([]);
  useEffect(() => {
    shown.current = lines;
  }, [lines]);

  // Kai's state follows the chat (see `newWordsKaiState`). `oops` holds for a moment after a failure.
  const [composerText, setComposerText] = useState(false);
  const [oops, setOops] = useState(false);
  const oopsTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const fail = useCallback(() => {
    setOops(true);
    clearTimeout(oopsTimer.current);
    oopsTimer.current = setTimeout(() => setOops(false), OOPS_MS);
  }, []);
  useEffect(() => () => clearTimeout(oopsTimer.current), []);
  const quiet = useRef(true); // false while a turn runs, a deck is made or Kai's lines are still showing
  const noticeTalk = useNoticeTalk({
    isQuiet: () => quiet.current,
    setQuiet: (q) => void (quiet.current = q),
    line: (from, text, translation) => local(from, text, from === 'user', translation),
    say: setComing,
    add: (line) => setLines((all) => [...all, line]),
    remove: (id) => setLines((all) => all.filter((l) => l.id !== id)),
    setOptions,
    setBusy,
    setFailed,
    fail,
    goReview: () => router.navigate('/review'),
  });
  const leaveNotice = noticeTalk.leave;
  // The newest talk, for the callbacks below (they must not change with every render).
  const talk = useRef(noticeTalk);
  useEffect(() => {
    talk.current = noticeTalk;
  });
  // Anything the learner does (typing, a tap, a scroll) starts the quiet clock again.
  const [activity, setActivity] = useState(0);
  const touch = useCallback(() => setActivity((a) => a + 1), []);
  const [resting, setResting] = useState<{ since: string; level: 'waiting' | 'sleeping' } | null>(null);
  // Older messages: the server said more are left; one page loads at a time, after the learner's own scroll.
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const dragged = useRef(false);
  // Figma K3: the added card is taller than the button it replaces. On the last line, the chat follows it down once.
  const followAdded = useRef(false);

  // The tab bar floats over the screen, so the composer sits above it. With the keyboard up the tab bar is hidden behind it.
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Queues Kai's lines of a finished turn. False when there is nothing to show.
  const take = useCallback((result: KaiTurnResult) => {
    if (!result.ok || result.turn.messages.length === 0) return false;
    const { messages, options: next, choices, action } = result.turn;
    const review = result.turn.review;
    const last = messages.at(-1);
    if (review?.counted && last) setReviews((r) => ({ ...r, [last.id]: review.word }));
    setComing({ lines: messages, options: asChoices(choices, next), action, changeId: messages.find((m) => m.planChange?.state === 'working')?.planChange?.id });
    return true;
  }, []);

  // Kai opens the chat when it has something new to say (the server decides: at most once in 12 hours).
  // Asked when the tab is in view with the chat loaded, and when the app comes back to the front.
  const focused = useRef(false);

  // The deck is made: Kai says so (the server answers once per deck). False when Kai has nothing to add.
  const sayReady = useCallback(
    async (deckId: string, justMade: boolean) => {
      told.current.add(deckId);
      if (justMade) void showReviewDot();
      setBusy(true);
      const result = await api.deckReady(deckId);
      setBusy(false);
      if (!take(result)) return false;
      if (!justMade) void showReviewDot(); // made while the learner was away
      setCelebrate((n) => n + 1);
      return true;
    },
    [take],
  );
  const { drawing, draw } = useDeckPictures({ quietRef: quiet, take, setBusy });
  // Makes a deck Kai offered. The caller has taken the turn (`quiet`).
  const makeDeck = useCallback(
    async (deck: ChatDeck) => {
      setMaking(deck);
      setGreeting(false);
      setFailed(null);
      setCelebrate(0);
      let made: Awaited<ReturnType<typeof api.generateDeck>>;
      try {
        made = await api.generateDeck(deck.id); // waits for the server's job, also one that was started before
      } catch {
        // Nothing was made: the cards come back and Kai says so.
        setMaking(null);
        fail();
        setLines((all) => withDeckStatus(all, deck.id, 'proposed'));
        return setComing({ lines: [local('kai', MAKE_FAILED)], options: [], action: null, keepOptions: true });
      }
      setLines((all) => withDeckStatus(all, deck.id, 'ready'));
      setMaking(null);
      setPinY(null);
      setPinDeck(deck.id);
      void draw(made); // the pictures come after the words: the card counts them, and Kai says when they are done
      if (!(await sayReady(deck.id, true))) quiet.current = true;
    },
    [sayReady, fail, draw],
  );
  function generate(deck: ChatDeck) {
    if (!quiet.current) return; // Kai is answering, or another deck is being made
    quiet.current = false;
    touch();
    void makeDeck(deck);
  }

  // Kai's message after a round (build 18, item 114): Kai says it in the chat. False = nothing to say now.
  const showNotice = useCallback(
    (bySend: boolean) => {
      if (!talk.current.show(bySend)) return false;
      touch();
      unpin();
      asked.current = null;
      aboutCard.current = null;
      setMenuOn(false);
      setGreeting(false);
      setFailed(null);
      return true;
    },
    [touch, unpin],
  );
  // "Add your own deck" on Decks (Figma D1). Kai asks at once, with the app's own line (no wait, no model); the server
  // saves the same question when the answer comes (`asked`, contract 13b). "At once" = no server call: Kai still types it. Build 12 (item 94): the two buttons above
  // the text box are gone. Kai teaches "add your own words" and "make a deck" in the chat (the day's opener).
  const askDeck = useCallback(() => {
    if (!quiet.current) return;
    quiet.current = false; // until the question is on screen
    touch();
    unpin();
    tap('light');
    leaveNotice();
    asked.current = 'make_deck';
    aboutCard.current = null;
    setOptions([]);
    setMenuOn(false);
    setGreeting(false);
    // Asked again before the answer: the question shows once.
    // In the learned language with its translation, so it follows the switch (2026-12-14).
    const ask = kaiLine('tabAskDeck', t('kai.tab.askDeck'));
    const question = local('kai', ask.text, false, ask.translation);
    const before = askLine.current;
    askLine.current = question.id;
    if (before !== null) setLines((all) => (all.at(-1)?.id === before ? all.slice(0, -1) : all));
    // Build 18 (item 116): Kai types it (the dots), then the line comes with its pop and soft tap.
    setComing({ lines: [question], options: [], action: null });
  }, [t, touch, unpin, leaveNotice]);
  // V3 (docs/product.md 7.0; Figma A6): the round Kai button on a review card opens the tab about that word. Kai says
  // which word, and offers: make a sentence, more examples, or a question. What the learner says next goes to Kai
  // with the card (build 12, contract 13i): the server saves Kai's line about the word, and Kai knows the word.
  const aboutWord = useCallback(
    (cardId: string, word: string, info: KaiWordInfo = {}) => {
      quiet.current = false; // until the line is on screen
      touch();
      unpin();
      leaveNotice();
      aboutCard.current = cardId;
      asked.current = null;
      setMenuOn(false);
      setGreeting(true);
      // 2026-12-14: Kai's line and its three options are Kai's own lines, in the learned language with a translation,
      // so they follow the translation switch like every Kai line. (They were app texts: Persian with the switch off.)
      const about = kaiLine('tabAboutWord', t('kai.tab.aboutWord', { word }), { word });
      const line = local('kai', about.text, false, about.translation);
      setChips((c) => ({ ...c, [line.id]: { word, ...info } }));
      const offer = (key: 'tabWordSentence' | 'tabWordExamples' | 'tabWordQuestion', text: 'kai.tab.wordSentence' | 'kai.tab.wordExamples' | 'kai.tab.wordQuestion'): KaiChoice => ({ ...kaiLine(key, t(text, { word }), { word }), action: null });
      // Build 18 (item 116): Kai types it (the dots), then the line, then the three options.
      setOptions([]);
      setComing({ lines: [line], options: [offer('tabWordSentence', 'kai.tab.wordSentence'), offer('tabWordExamples', 'kai.tab.wordExamples'), offer('tabWordQuestion', 'kai.tab.wordQuestion')], action: null });
    },
    [t, touch, unpin, leaveNotice],
  );
  const open = useCallback(async () => {
    if (!quiet.current) return;
    const start = takeKaiStart();
    // "Add your own deck" on Decks: the tab shows with "Make your own deck" started, instead of Kai's opening.
    if (start === 'deck') return askDeck();
    // Kai's message after a round (build 18, item 114): Kai says it here. Answered meanwhile: the chat opens as usual.
    if (start === 'notice') {
      if (showNotice(true)) return;
    } else if (start) return aboutWord(start.cardId, start.word, { translation: start.translation, stage: start.stage });
    // Kai asked the app's own question (a deck, a card's word) and waits for the answer: the opening or the day's
    // opener would come in under it (found on Android, 2026-12-06).
    if (asked.current || aboutCard.current || talk.current.id()) return;
    quiet.current = false;
    // First a plan change that was left half way: still running, or over while the learner was away.
    const change = pendingChange(shown.current, toldChanges.current);
    if (change) return setChanging(change);
    // Then a deck that was left half way: still being made, or made while the learner was away.
    const pending = pendingDeck(shown.current, told.current);
    if (pending?.status === 'generating') return void makeDeck(pending);
    if (pending && (await sayReady(pending.id, false))) return;
    // Round 5 (contract 13a): the day's opener. Lines of an old opener that was never answered go; new lines are Kai's
    // opening. Batch 0 (2026-12-08): the opener is usually read ahead (`preloadKai`), and its lines show at once, with no
    // typing dots. Once the server has an opener for today, Kai never opens the chat a second time: that put "Hello
    // Hamid! Today you practiced 10 words" in the middle of a talk. With no opener (or a server from before round 5)
    // Kai opens the chat as before.
    let day: Awaited<ReturnType<typeof api.fetchKaiOpener>> | null = await takePreloadedOpener();
    if (!day) setBusy(true);
    try {
      day ??= await api.fetchKaiOpener();
    } catch {
      day = null; // no opener today: the opening below
    }
    if (day?.opener) {
      void noteShown(day.opener); // counted once per note
      const next = withOpener(shown.current, day);
      if (day.removed.length) setLines(next.lines);
      if (!next.fresh.length) {
        setBusy(false);
        quiet.current = true;
        return;
      }
      // The buttons of Kai's newest line come with the chat (`choices`), so the chat is read once more for them.
      let buttons = next.choices;
      if (!buttons.length) {
        try {
          const now = await api.fetchKaiChat();
          buttons = asChoices(now.choices, now.options);
        } catch {
          // no buttons: the learner can still write
        }
      }
      setBusy(false);
      setGreeting(true);
      setLines((all) => next.fresh.reduce(withLine, all));
      setOptions(buttons);
      kaiLineFelt();
      quiet.current = true;
      return;
    }
    setBusy(true);
    const opening = await api.openKaiChat();
    setBusy(false);
    // A failed opening is quiet: the learner can still write, and Kai opens next time.
    if (opening.ok && opening.turn.messages.length) {
      setOptions([]);
      setGreeting(true);
      take(opening);
    } else {
      quiet.current = true;
    }
  }, [take, makeDeck, sayReady, askDeck, aboutWord, showNotice]);

  const firstLoad = useRef(true);
  useEffect(() => {
    let live = true;
    const kept = firstLoad.current ? preloaded : null;
    firstLoad.current = false;
    void (async () => {
      try {
        // Kai's own lines come with the chat (a short wait at most: the app's own text stands in until they are here).
        // A chat read ahead brought them already (`preloadKai`): it shows at once, as before.
        const [chat] = kept ? [kept] : await Promise.all([api.fetchKaiChat(), Promise.race([loadKaiLines(), new Promise<void>((done) => setTimeout(done, OWN_LINES_WAIT_MS))])]);
        if (!live) return;
        setLines(chat.messages);
        setHasMore(chat.hasMore === true);
        setOptions(asChoices(chat.choices, chat.options));
        setMenu(chat.menu ?? []);
        startTranslation(chat.translationOn, chat.nativeLanguage);
        setLoad('ready');
      } catch {
        if (live) setLoad('error');
      }
    })();
    return () => {
      live = false;
    };
  }, [attempt, startTranslation, preloaded]);

  const ready = load === 'ready';
  // A deck idea tapped in the word plan (Progress tab) waits for this chat: it is sent once the tab is open and Kai is
  // quiet. Kai may still be saying hello, so look again for a few seconds. Returns how to stop looking.
  const latestSend = useRef<(text: string) => Promise<void>>(async () => {});
  useEffect(() => {
    latestSend.current = send;
  });
  const sendPendingAsk = useCallback(() => {
    if (!hasPendingAsk()) return undefined;
    let tries = 0;
    const timer = setInterval(() => {
      if (quiet.current) {
        const ask = takePendingAsk();
        if (ask) void latestSend.current(ask);
      }
      if (!hasPendingAsk() || ++tries > 40) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, []);
  // Round 5: each time the tab shows, the sounds are made ready and the server counts it (contract 13e).
  useFocusEffect(
    useCallback(() => {
      prepareSounds();
      kaiNoteRead(); // today's note is read now: the dot on the tab goes
      void Promise.resolve()
        .then(() => api.kaiTabOpened())
        .catch(() => {});
    }, []),
  );
  // Leaving the tab closes the keyboard, else iOS brings it back with the tab, over the tab bar. Its own effect with no
  // inputs: it runs only when the tab loses focus, never while the learner types.
  useFocusEffect(useCallback(() => closeKeyboard, []));
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      void loadKaiNotice();
      if (ready) void open();
      const stop = ready ? sendPendingAsk() : undefined;
      return () => {
        focused.current = false;
        stop?.();
      };
    }, [ready, open, sendPendingAsk]),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && ready && focused.current) void open();
    });
    return () => sub.remove();
  }, [ready, open]);

  // One line at a time: typing dots for about a second, then the line. Options come after the last line.
  useEffect(() => {
    const [next, ...rest] = coming.lines;
    if (!next) return;
    const timer = setTimeout(() => {
      setLines((all) => withLine(all, next));
      setComing((c) => ({ ...c, lines: rest }));
      kaiLineFelt(); // round 5: each new Kai bubble comes with a tap and a pop
      if (rest.length === 0) {
        coming.after?.();
        if (!coming.keepOptions) setOptions(coming.options);
        if (coming.changeId) setChanging(coming.changeId); // the turn is not over: Kai is changing the plan
        else if (coming.action !== 'review') quiet.current = true;
      }
    }, typingMs(next.text));
    return () => clearTimeout(timer);
  }, [coming]);

  // Kai said "I take you to Review": one second after the last line, open the tab.
  const leaving = coming.action === 'review' && coming.lines.length === 0;
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => {
      setComing(NONE);
      quiet.current = true;
      if (focused.current) router.navigate('/review'); // the learner may have left for another tab in that second
    }, REVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [leaving, router]);

  // Kai is changing the plan: ask the server how it is doing, then let Kai say what changed (once per change).
  useEffect(() => {
    if (!changing) return;
    let live = true;
    let misses = 0;
    const started = Date.now();
    const finish = async () => {
      toldChanges.current.add(changing);
      setBusy(true);
      // A change that Kai's message started (a yes): the message tells its end, with the "What changed" card.
      const told = await talk.current.changeEnded(changing);
      if (told !== undefined) {
        if (!live) return;
        setBusy(false);
        setChanging(null);
        if (!told) return void (quiet.current = true);
        if (told.lines.some((l) => l.planChanged?.state === 'done')) setCelebrate((n) => n + 1);
        return setComing(told);
      }
      const result = await api.planChanged(changing);
      if (!live) return;
      setBusy(false);
      setChanging(null);
      if (!take(result)) return void (quiet.current = true);
      if (result.ok && result.turn.messages.some((m) => m.planChanged?.state === 'done')) setCelebrate((n) => n + 1);
      else fail();
    };
    const look = async () => {
      let state: Awaited<ReturnType<typeof api.fetchPlanChange>> | null = null;
      try {
        state = await api.fetchPlanChange(changing);
        misses = 0;
      } catch {
        misses++;
      }
      if (!live) return;
      if (state === 'done' || state === 'failed') return void finish();
      // Too long, or the server cannot be reached: the wait ends quietly. Kai speaks when the chat opens next.
      if (misses >= CHANGE_MISSES || Date.now() - started > CHANGE_WAIT_MS) {
        setChanging(null);
        quiet.current = true;
        return;
      }
      timer = setTimeout(() => void look(), CHANGE_POLL_MS);
    };
    let timer = setTimeout(() => void look(), 0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [changing, take, fail]);

  const typing = busy || coming.lines.length > 0 || changing !== null;
  // A new line at the bottom scrolls the chat down. Older messages joining at the top do not.
  const newest = lines.at(-1)?.id;
  useEffect(() => {
    if (pinY !== null) return void scroll.current?.scrollTo({ y: Math.max(0, pinY - space[8]), animated: true });
    scrollChatToEnd(scroll, !typing && !making && (options.length > 0 || (menuOn && menu.length > 0)));
  }, [newest, typing, options, failed, making, menuOn, menu, pinY]);

  // The learner's turn and nothing happens: Kai waits after 20 seconds and sleeps after 2 minutes.
  // `moment` changes with anything that happens, and a rest only counts for the moment it started in.
  const usersTurn = ready && !typing && making === null;
  const moment = `${activity}:${lines.length}:${composerText}`;
  useEffect(() => {
    if (!usersTurn || composerText) return;
    const wait = setTimeout(() => setResting({ since: moment, level: 'waiting' }), QUIET_MS);
    const sleep = setTimeout(() => setResting({ since: moment, level: 'sleeping' }), SLEEP_MS);
    return () => {
      clearTimeout(wait);
      clearTimeout(sleep);
    };
  }, [usersTurn, composerText, moment]);
  const rest = usersTurn && resting?.since === moment ? resting.level : null;

  function typed(text: string) {
    const has = text.trim() !== '';
    setComposerText(has);
    touch();
    if (!has) return;
    // Kai listens now: the wave or the cheer is over.
    setGreeting(false);
    setCelebrate(0);
  }

  // The page before the oldest line on screen. A failed load is quiet: the next scroll to the top tries again.
  async function loadOlder() {
    const oldest = shown.current.find((l) => !l.id.startsWith(LOCAL));
    if (!oldest) return;
    setLoadingOlder(true);
    try {
      const page = await api.fetchKaiChat(oldest.id);
      setLines((all) => withOlder(all, page.messages));
      setHasMore(page.hasMore === true);
    } catch {
      // nothing to show
    }
    setLoadingOlder(false);
  }
  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!hasMore || loadingOlder || !dragged.current || e.nativeEvent.contentOffset.y > TOP_PX) return;
    dragged.current = false; // one page per scroll of the learner's own
    void loadOlder();
  }

  // kind: the tapped option's kind, when the server gave one (Kai chat step 1, part B; only for the events).
  async function send(text: string, tapped = false, kind?: string | null) {
    if (!quiet.current) return; // Kai is still answering; the composer keeps the text
    quiet.current = false;
    unpin();
    touch();
    const retry = failed !== null;
    const before = options;
    const mine = local('user', text, tapped);
    setLines((all) => [...all, mine]);
    setOptions([]);
    setMenuOn(false);
    setFailed(null);
    setGreeting(false);
    setCelebrate(0);
    setBusy(true);
    const answering = asked.current;
    const card = aboutCard.current;
    asked.current = null;
    aboutCard.current = null;
    // While Kai's message after a round is being talked about, the text goes to Kai with it (on a question: the answer).
    const about = answering || card ? null : noticeTalk.id();
    const voice = takeSpokenSend() && !tapped; // the mic wrote it
    nextKaiSend({ tapped, ...(voice ? { voice } : {}), ...(tapped && kind ? { kind } : {}) });
    const result = answering ? await api.sendKaiAsked(text, answering) : card ? await api.sendKaiAboutCard(text, card) : about ? await api.sendKaiMessage(text, about) : await api.sendKaiMessage(text);
    setBusy(false);
    if (result.ok) {
      if (about) noticeTalk.typed();
      // The composer cleared itself on send. After a retry the text was put back by us, so take it out again.
      if (retry) {
        setDraft((d) => ({ key: d.key + 1, text: '' }));
        setComposerText(false);
      }
      if (!take(result)) quiet.current = true;
      return;
    }
    if (result.error === 'too_many_messages') return setComing({ lines: [local('kai', TOO_MANY)], options: [], action: null });
    // Nothing was saved: take the bubble back, and give the learner their text and the options again.
    quiet.current = true;
    asked.current = answering;
    aboutCard.current = card;
    setLines((all) => all.filter((l) => l.id !== mine.id));
    setOptions(before);
    setFailed(text);
    setDraft((d) => ({ key: d.key + 1, text }));
    setComposerText(true);
    fail();
  }

  // The Add button of a word card. A new word is waiting in Review, so its tab gets the red dot.
  async function addWord(messageId: string) {
    touch();
    tap('light');
    const { already } = await api.addKaiWord(messageId);
    if (!already) {
      if (lines.at(-1)?.id === messageId) followAdded.current = true;
      void showReviewDot();
      setCelebrate((n) => n + 1);
    }
    return already ? ('already' as const) : ('added' as const);
  }
  // "Add all" under a table of words (build 12, contract 13g).
  async function addWords(messageId: string) {
    touch();
    tap('light');
    const { words } = await api.addKaiWords(messageId);
    if (words.every((w) => w.already)) return;
    if (lines.at(-1)?.id === messageId) followAdded.current = true;
    void showReviewDot();
    setCelebrate((n) => n + 1);
  }

  function toggleTranslation() {
    touch();
    translation.toggle();
  }

  const madeDeck = (decks: ChatDeck[]) => decks.find((d) => d.status === 'ready' && drawing?.id !== d.id);
  // Figma KT4: a made deck shows alone, as a card with Open deck (while its pictures are drawn: the ideas card). The
  // same on the line that offered it and on a later line that names it again ("the pictures are ready").
  const deckCards = (decks: ChatDeck[]) => {
    const made = madeDeck(decks);
    if (!made) return <DeckIdeas decks={decks} showTranslation={translation.on} making={making?.id ?? null} locked={typing || making !== null} count={madeWords} drawing={drawing} onGenerate={generate} onOpen={(d) => router.push(`/deck/${d.id}`)} />;
    return (
      <View testID="made-deck-place" onLayout={(e) => made.id === pinDeck && setPinY(e.nativeEvent.layout.y)}>
        <MadeDeckCard deck={made} onOpen={() => router.push(`/deck/${made.id}`)} />
      </View>
    );
  };
  // "Show my plan": the Decks tab, which reads the plan again.
  const showPlan = () => router.navigate('/(tabs)/decks');
  // The options on screen: Kai's own, or the four of the menu. One line each, by the translation switch.
  const offered = options.length ? options : menuOn ? menu : [];
  function pick(label: string) {
    const choice = offered.find((c) => optionLabel(c, translation.on) === label);
    if (choice?.action === 'show_plan') return showPlan();
    if (choice && noticeTalk.pick(choice, label)) return touch();
    void send(label, true, choice?.kind);
  }
  const header = (
    <KaiHeader
      pose={newWordsKaiState({ failed: oops, making: making !== null, waiting: busy || changing !== null, typing: coming.lines.length > 0, composerText, rest, celebrate: celebrate > 0, greeting })}
      playKey={celebrate}
      progress={making ? madeWords / making.wordCount : undefined}
      compact
      back={false}
      report={{ chat: 'kai_tab', messages: lines }}
      left={ready ? <TranslationToggle code={translation.code} on={translation.on} onToggle={toggleTranslation} /> : undefined}
      right={<ProfileButton onPress={() => router.push('/profile')} />}
    />
  );

  // Dev builds only: lets the Maestro flows check that the guest user survives a restart (as on the other tabs).
  const devDotLine = reviewDot ? 'review dot on' : 'review dot off';
  const devId =
    __DEV__ && me ? (
      <>
        <Text testID="dev-user-id" style={[type.caption, styles.dev]}>
          {me.id}
        </Text>
        {/* The Review tab's red dot is a native badge with no text, which Maestro cannot see. This line says the same thing. */}
        <Text testID="dev-review-dot" style={[type.caption, styles.dev]}>
          {devDotLine}
        </Text>
      </>
    ) : null;

  const days = dayLabels(lines, new Date(), getLanguage());
  const wordChips = { ...cardChips(lines), ...chips };

  if (!ready)
    return (
      <View style={styles.root}>
        {header}
        {devId}
        {load === 'loading' ? (
          <View accessible accessibilityLabel={t('newWords.loading')} style={styles.center} />
        ) : (
          <View style={styles.center}>
            <LoadError
              message={t('newWords.loadFailed')}
              onRetry={() => {
                setLoad('loading');
                setAttempt((a) => a + 1);
              }}
            />
          </View>
        )}
      </View>
    );

  return (
    <KeyboardAvoidingView style={styles.root} behavior={avoidKeyboard()}>
      {header}
      {devId}
      {notice && !noticeTalk.on ? <NoticeLine onShow={() => showNotice(false)} /> : null}
      <View style={styles.scroll}>
      <ScrollView
        ref={scroll}
        {...chatScrollProps}
        style={styles.scroll}
        contentContainerStyle={[styles.messages, chatMessagesGrow]}
        // Older messages join at the top: the line the learner is reading stays where it is.
        maintainVisibleContentPosition={KEEP_PLACE}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onContentSizeChange={() => {
          if (!followAdded.current) return;
          followAdded.current = false;
          scroll.current?.scrollToEnd({ animated: true });
        }}
        onScrollBeginDrag={() => {
          dragged.current = true;
          unpin();
          touch();
          closeKeyboard(); // any scroll of the messages closes the keyboard
        }}
      >
        {newestCards(lines).map((l) => (
          <Fragment key={l.id}>
            {days[l.id] ? (
              <Text testID="kai-day" style={[type.label, styles.day]}>
                {days[l.id]!.toLocaleUpperCase(getLanguage())}
              </Text>
            ) : null}
            {l.decksAbove?.length ? deckCards(l.decksAbove) : null}
            {l.tapped ? (
              <RiseIn>
                <ChatBubble from={l.from} text={l.text} />
              </RiseIn>
            ) : (
              <ChatBubble chat="kai_tab" from={l.from} text={l.text} translation={l.translation} showTranslation={translation.on} />
            )}
            {wordChips[l.id] ? <WordChip {...wordChips[l.id]!} /> : null}
            {l.planChanged?.state === 'done' ? <PlanChangeCard card={l.planChanged} /> : null}
            {/* Under every word Kai explains: its card with "Add to my words". Several words: one table with "Add all". */}
            {l.word ? <WordAdd word={l.word} onAdd={() => addWord(l.id)} /> : null}
            {l.words?.length ? <WordTable words={l.words} onAddAll={() => addWords(l.id)} /> : null}
            {l.decks?.length ? deckCards(l.decks) : null}
            {reviews[l.id] ? <ReviewLine word={reviews[l.id]!} /> : null}
          </Fragment>
        ))}
        {typing ? <TypingBubble /> : null}
        {failed ? <LoadError message={t('newWords.answerFailed')} onRetry={() => (noticeTalk.retry(failed) ? undefined : void send(failed))} /> : null}
        <ReplyOptions options={typing || making ? [] : offered.map((c) => optionLabel(c, translation.on))} onPick={pick} hint={false} />
        </ScrollView>
        {loadingOlder ? (
          // Over the chat, not in it: the messages do not move while the page loads.
          <View pointerEvents="none" style={styles.older}>
            <Text accessibilityLabel={t('newWords.olderSpoken')} style={[type.caption, styles.olderText]}>
              {t('newWords.older')}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={keyboard ? styles.composerTyping : styles.composer}>
        <Composer where="kai" key={draft.key} defaultValue={draft.text} placeholder={t('kai.tab.placeholder')} onSend={(text) => void send(text)} onTextChange={typed} maxLength={500} canSend={!typing && !making} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: layout.sideMargin },
  scroll: { flex: 1 },
  messages: { paddingHorizontal: layout.sideMargin, paddingVertical: space[16], gap: space[8] },
  older: { position: 'absolute', top: space[8], left: 0, right: 0, alignItems: 'center' },
  olderText: { color: colors.muted, backgroundColor: colors.canvas, paddingHorizontal: space[12], paddingVertical: space[4], borderRadius: radius.pill, overflow: 'hidden' },
  // The iOS tab bar floats over the screen: the text box sits above it. With the keyboard up the bar is behind it.
  composer: { paddingBottom: layout.tabBarClearance + space[8] },
  composerTyping: { paddingBottom: space[12] },
  dev: { color: colors.subtle, textAlign: 'center', paddingTop: space[4] },
  day: { color: colors.muted, textAlign: 'center', paddingTop: space[4] }, // Figma K1 "TODAY", Paper/Label
});
