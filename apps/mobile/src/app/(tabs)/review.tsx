import { Text } from "@/components/app-text";
import { useT } from '@/i18n';
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import RoundScreen from "@/app/review/round";
import { api } from "@/auth/boot";
import { useMe } from "@/auth/me-store";
import { ButtonPrimary } from "@/components/button";
import { Icon } from "@/components/icon";
import { LangText } from "@/components/lang-text";
import { LoadError, Waiting } from "@/components/load-state";
import { PLANT_MIN, PlantStage } from "@/components/plant-stage";
import { Kai } from "@/kai/kai";
import { CARDS_WAIT_MS, EXTRA_WAIT_MS, inTime, TAPPED_WAIT_MS } from '@/platform/in-time';
import * as KeyStore from '@/platform/key-store';
import { savesDone } from '@/review/saver';
import { askTutorial } from "@/review/first-round";
import { isIntroDone } from "@/review/intro";
import { startKaiNotice } from "@/kai-tab/start";
import { getKaiNotice, isKaiNoticeUnread, loadKaiNotice, useKaiNotice } from "@/review/kai-notice";
import { DayCounts, DayTotals, type DayNumbers } from "@/review/day-counts";
import { appNow, syncDevClock } from "@/review/dev-clock";
import { dayNumbers } from "@/review/day-counts";
import { dayOneAskDone, watchRounds } from "@/rate/ask";
import { readKept, reopen, reviewDayOf, startKeeping, type Kept } from "@/review/round-keeper";
import { itemId, type Round } from "@/review/types";
import { addToRound, backFromUseIt, getRound, newSessionLog, putFirst, restoreLog, setOpenInTab, setPhase, setRound, startRounds, useOpenInTab, useRound } from "@/review/round-store";
import { track } from "@/analytics";
import { trackOneCopy } from "@/analytics/seen";
import { MORE_DEFAULT, loadMoreMinutes, saveMoreMinutes } from "@/practice/more-minutes";
import { doneToday, fromServer, loadPractice, moreSession, practiceState, toMorePage, usePracticeWait, useUsedMinutes } from "@/practice/session";
import { accessNow, useAccess } from "@/access/access";
import { fitPick, freeLeft, moreChoices, outOfMinutes } from "@/access/limits";
import { firstRoundPaywall, tryPro } from "@/paywall/try-pro";
import { askToSaveAfterPurchase } from "@/auth/save-ask";
import { dropAhead } from "@/practice/stream";
import { clearPracticeStart, practiceStartMove, usePracticeStartAsked } from "@/practice/start-ask";
import { colors, green, layout, lift, ochre, radius, sheetShadow, space, type } from "@/theme/theme";
import { widgetSetupShown, widgetTexts } from "@/widgets/how-to";
import { getInstalled } from "@/widgets/installed";
import { syncWidget, useWidgetUrl } from "@/widgets/sync";
import { ReminderAsk } from "@/notifications/reminder-ask";
import { tapped, useOpeningEnded, useTapped } from "@/widgets/tapped";

const KAI_SIZE = 224;
const KAI_SMALL = 150; // the day-end screen with its two big numbers under Kai
const KAI_PEEK = 150; // Figma W1: Kai says hello from behind the widget card
const CLOSE = 44; // Figma W1: the round close button on the card
// The review day the widget setup card was last shown between rounds: once a day at most (listed in SECURE_KEYS).
export const WIDGET_CARD_DAY = 'lockwords.widgetCardDay';

// Not the stack: loading, a load that failed, or nothing more for now (the next words are being made, or all done).
type TabView = { kind: 'loading' } | { kind: 'failed' } | { kind: 'over'; soon: boolean; today?: DayNumbers | null };

// The Practice tab (b20-practice-minutes, 2B; it replaced round 4's rounds): the stack of cards with the practice clock,
// one stream with no round card (src/app/review/round.tsx). When the learner's minutes are reached the end cards come;
// a swipe on the last one goes on: Kai's message first when Kai has one the learner has not read (the Kai tab, build 18
// item 114), then the widget setup card once a day while the widget is not set up, then the practice more page
// ("Practice for 4 more minutes", "I'm done for today"). "I'm done for today" shows "See you tomorrow" for the rest of
// the review day. Coming back (another tab, a restart) opens the same place (round-keeper.ts, src/practice/session.ts).

// The open stack kept on the phone, put back in the store. false = none (or not before the first session is over:
// that session is the onboarding practice, with its own full screen).
// Tab loading fix (Hamid, 2026-12-14: testers saw "Loading" on Practice): a stack that was being played shows at once,
// as it was kept; the server is asked after, and its answer makes the stack true in the background (`checkKept`).
async function reopenKept(onGone: () => void): Promise<boolean> {
  try {
    const kept = await readKept();
    if (!kept || !(await isIntroDone())) return false;
    const phase = kept.phase ?? 'round';
    if (phase !== 'round') {
      // After the goal. Left in the Kai tab for Kai's message, or on the widget page: the practice more page.
      // A round card kept by an older build (no `planted` list) is not an end card: the more page too.
      const old = phase === 'end' && !Array.isArray((kept.end as { planted?: unknown } | null | undefined)?.planted);
      const back = old || phase === 'kaiOpen' || phase === 'kai' || phase === 'widgetOpen' ? 'more' : phase;
      setRound(kept.items, kept.source, kept.index, { info: kept.info, log: kept.log, phase: back, end: kept.end });
      return true;
    }
    if (kept.index >= kept.items.length && !kept.rest?.length) return false;
    // The session goes on: its log comes back first, so it stays whatever stack opens.
    restoreLog(kept.log ?? []);
    setRound([...kept.items, ...(kept.rest ?? [])], kept.source, kept.index, { info: kept.info, log: kept.log });
    void checkKept(kept, onGone);
    return true;
  } catch {
    return false; // no connection: the tab loads as usual and says so
  }
}

// The kept stack made true with the server: "next" answers are read again with the next answer, today's with
// today's. Items done stay; items to do that the server no longer has leave; the server's other items join the end.
// Nothing changes when the stack was replaced meanwhile (a widget tap, a new load) or the read failed. When the server
// has none of the items any more, `onGone` loads the tab again from the server.
async function checkKept(kept: Kept, onGone: () => void) {
  const shown = getRound().items;
  let server: Round;
  try {
    server = kept.source === 'next' ? await api.nextRound() : await api.fetchRoundItems();
  } catch {
    return; // the kept stack stays; its swipes are saved as usual
  }
  const now = getRound();
  if (now.items !== shown || now.phase !== 'round') return;
  const open = reopen({ ...kept, items: now.items, index: now.index, rest: now.rest }, server);
  if (!open) return onGone();
  // The card the learner looks at stays, also when the server no longer has it: a late answer never takes a card away in
  // the middle (Hamid, 2026-12-15). Its swipe is then refused quietly (src/review/saver.ts).
  const shownNow = now.items[now.index];
  if (shownNow && !open.items.slice(open.index).some((i) => itemId(i) === itemId(shownNow))) open.items.splice(open.index, 0, shownNow);
  setRound([...open.items, ...open.rest], kept.source, open.index, { info: kept.info, log: getRound().log });
}

// The log of the session that is going on: the one in memory, or after a new start of the app the one kept on the
// phone with a stack that was still being played. A stack kept after the goal has an ended session's log: not that.
async function sessionLog() {
  const now = getRound().log;
  if (now.length) return now;
  const kept = await readKept().catch(() => null);
  return kept && (kept.phase ?? 'round') === 'round' ? (kept.log ?? []) : [];
}

// The day's practice time and minutes: the phone's kept value and the server's, the larger wins.
// Tab loading fix (2026-12-14): only the phone's value is waited for; the server's comes when it comes (it never
// changes the stage), so the round is asked at once instead of after it.
async function readPractice() {
  await loadPractice();
  void Promise.resolve()
    .then(() => api.fetchSummary())
    .then(fromServer)
    .catch(() => {}); // the phone's own count goes on
}
// The widget setup card shows after the goal when the server says the widget is not set up and it was not shown
// today. Asking marks today.
export async function widgetCardDue(): Promise<boolean> {
  if (!widgetSetupShown()) return false; // web: no widgets
  try {
    const home = await inTime(() => api.fetchReviewHome(), EXTRA_WAIT_MS); // a late answer: no card this time
    if (!home.widgetCardOpen) return false;
    const found = getInstalled(); // a widget found on the phone: no card, before the server knows
    if (found?.lock || found?.home) return false;
    const day = reviewDayOf(appNow());
    if ((await KeyStore.getItemAsync(WIDGET_CARD_DAY)) === day) return false;
    await KeyStore.setItemAsync(WIDGET_CARD_DAY, day);
    return true;
  } catch {
    return false;
  }
}

export default function ReviewScreen() {
  const t = useT();
  const router = useRouter();
  const me = useMe();
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<TabView>({ kind: 'loading' });
  const notice = useKaiNotice();
  const { phase } = useRound();
  // Whether the stack is on screen lives in the round store, so every copy of this screen agrees.
  const inRound = useOpenInTab();
  // free-limits: the free minutes left today (null = no limit) and where the out-of-minutes page came from.
  const access = useAccess();
  const usedMinutes = useUsedMinutes();
  const left = freeLeft(access, usedMinutes);
  useEffect(() => startKeeping(), []); // the open stack is kept on the phone (round 3, part B; round 4, A5)
  const roundOpen = useRef(false);
  useEffect(() => {
    roundOpen.current = inRound;
  }, [inRound]);
  const tutorialPushed = useRef(false);

  // Nothing more for now. Build 12 (item 96): the screen shows what was planted and watered today; the numbers come a
  // moment later (an older server, or no network: the screen stays without them).
  const over = useCallback((soon: boolean) => {
    setOpenInTab(false);
    setView({ kind: 'over', soon });
    if (soon) return;
    void Promise.resolve()
      .then(() => api.fetchSummary())
      .then((summary) => setView((now) => (now.kind === 'over' && !now.soon ? { ...now, today: dayNumbers(summary?.today) } : now)))
      .catch(() => {});
  }, []);

  // A load that a widget tap overtakes is dropped.
  const loads = useRef(0);
  const load = useCallback(() => {
    dropAhead();
    void syncWidget(); // the hard words may have changed: the widget gets its new plan
    const mine = ++loads.current;
    const taps = tapped.opened();
    const stillMine = () => mine === loads.current && taps === tapped.opened();
    void (async () => {
      await syncDevClock(); // dev builds on the local stack only: the server's moved review day (dev-clock.ts)
      await readPractice();
      const stage = practiceState().stage;
      // Today's stack from the server (no stack kept on the phone, or the kept one is gone on the server).
      const fresh = async () => {
        try {
          const today = await inTime(() => api.fetchRoundItems(), CARDS_WAIT_MS);
          if (!stillMine()) return;
          if (today.items.length && !(await isIntroDone())) {
            // The onboarding practice was left before its end: it opens again full screen, with its tutorial.
            setRound(today.items);
            setView({ kind: 'loading' });
            if (tutorialPushed.current) return;
            tutorialPushed.current = true;
            askTutorial(today.items);
            return router.push('/review/round');
          }
          startRounds(today, 'today');
          if (stage === 'more' || stage === 'done' || stage === 'ended') {
            setPhase(stage === 'done' ? 'done' : 'more');
            return setOpenInTab(true);
          }
          if (today.items.length) return setOpenInTab(true);
          if (today.canContinue === false) return over(!!today.wordsMaking);
          const next = await inTime(() => api.nextRound(), CARDS_WAIT_MS);
          if (!stillMine()) return;
          if (!next.items.length) return over(!!next.wordsMaking);
          startRounds(next, 'next');
          setOpenInTab(true);
        } catch {
          if (stillMine()) {
            setOpenInTab(false);
            setView({ kind: 'failed' });
          }
        }
      };
      if (await reopenKept(() => void (stillMine() && fresh()))) {
        if (!stillMine()) return;
        // The practice more page or the done page wins over a stack kept from before the goal.
        if ((stage === 'more' || stage === 'done') && getRound().phase === 'round') setPhase(stage);
        return setOpenInTab(true);
      }
      await fresh();
    })();
  }, [router, over]);

  // The practice more page (after the end cards, Kai's message and the widget card).
  const toMore = useCallback(() => {
    toMorePage();
    setPhase('more', null);
  }, []);
  // "Practice for N more minutes" (and "Practice more" on the done page): a new session at 0:00; the items that waited
  // come first (the stream asks the server when none waits).
  // `minutes`: the pick on the practice more page (2, 3 or 4). It is this session's length only; the daily minimum
  // stays as it is. Left out (a start from another place, as the My plan tab's Practice button): the learner's last
  // pick, read from the phone (3 with none).
  const practiceMore = useCallback((from: 'more' | 'done', minutes?: number, changed?: boolean) => {
    const start = (n: number) => {
      track('practice_more_tapped', { minutes: n, from, ...(changed === undefined ? {} : { changed }) });
      moreSession(n);
      newSessionLog();
      setPhase('round', null);
      setOpenInTab(true);
    };
    if (minutes !== undefined) return start(minutes);
    void loadMoreMinutes().then((n) => start(fitPick(n, freeLeft(accessNow(), practiceState().usedMinutes))));
  }, []);
  const stopToday = useCallback(() => {
    track('practice_stopped_today', { minutes: practiceState().minutes });
    doneToday();
    setPhase('done', null);
  }, []);
  // The Practice button on My plan or a deck page asked for a start (src/practice/start-ask.ts): from the practice more
  // page or the done page a new session starts at once, the same as the button on that page.
  const startAsked = usePracticeStartAsked();
  useEffect(() => {
    const move = practiceStartMove(startAsked, inRound ? phase : view.kind);
    if (move === 'wait') return;
    clearPracticeStart();
    if (move !== 'start') return;
    // free-limits: no free minutes left: the out-of-minutes page, never a session.
    if (outOfMinutes(freeLeft(accessNow(), practiceState().usedMinutes))) {
      outFrom = 'practice_button';
      toMorePage();
      setPhase('more', null);
      return;
    }
    practiceMore(phase === 'done' ? 'done' : 'more');
  }, [startAsked, inRound, phase, view.kind, practiceMore]);
  // After Kai's message: the widget card when it is due, else the practice more page.
  // Tab loading fix (2026-12-14): the question is asked when the learner goes to the Kai tab, so the answer is there
  // when they come back (no wait on the way back).
  const widgetAsk = useRef<Promise<boolean> | null>(null);
  const afterKai = useCallback(async () => {
    const due = widgetAsk.current ?? widgetCardDue();
    widgetAsk.current = null;
    const from = getRound().phase;
    const card = await due;
    if (getRound().phase !== from) return; // something else opened meanwhile (a widget tap)
    if (card) return setPhase('widget');
    toMore();
  }, [toMore]);
  // Kai's message is said in the Kai tab's chat (item 114): the tab starts with it.
  const toKai = useCallback(() => {
    startKaiNotice();
    router.navigate('/(tabs)/kai');
  }, [router]);
  // The last end card was swiped or tapped. Kai has a message the learner has not read: off to the Kai tab, once per
  // message. One that was read there and not answered waits there (the line on top of the Kai tab).
  // `going`: the last card has left and what comes next is being asked. The waiting plant shows, never the empty stack
  // the card flew off from, and each question has its time limit (2026-12-15, a tester on weak 4G).
  const [going, setGoing] = useState(false);
  const goingOn = useRef(false); // a swipe and a tap on the same card go on once
  const goOn = useCallback(() => {
    if (goingOn.current) return;
    goingOn.current = true;
    setGoing(true);
    void (async () => {
      let bought = false;
      try {
        await inTime(savesDone, EXTRA_WAIT_MS).catch(() => {}); // Kai's message counts the last answers
        // The very first session: the paywall, after the rating ask (docs/product.md 9). Closed or bought, the way goes on.
        if (getRound().end?.dayOne) {
          await inTime(dayOneAskDone, EXTRA_WAIT_MS).catch(() => {});
          bought = await firstRoundPaywall().catch(() => false); // no limit here: the learner is reading the paywall
        }
        const message = await inTime(loadKaiNotice, EXTRA_WAIT_MS).catch(getKaiNotice);
        if (getRound().phase !== 'end') return; // a widget tap opened its word meanwhile
        if (message && isKaiNoticeUnread(message)) {
          widgetAsk.current = widgetCardDue();
          setPhase('kaiOpen');
          return toKai();
        }
        await afterKai();
      } finally {
        goingOn.current = false;
        setGoing(false);
        if (bought) await askToSaveAfterPurchase(); // last, so the log in page opens on top
      }
    })();
  }, [afterKai, toKai]);
  // A server answer was used up: the widget gets its new plan (the hard words go to the lock screen now), and Kai's
  // message is read early.
  const onDone = useCallback(() => {
    void syncWidget();
    void loadKaiNotice();
  }, []);
  const onEmpty = useCallback(
    (why: 'soon' | 'allDone' | 'failed') => {
      if (why !== 'failed') return over(why === 'soon');
      setOpenInTab(false);
      setView({ kind: 'failed' });
    },
    [over],
  );

  // A tap on the widget: the stack opens at once, with the tapped word as the first card. With a stack open, on top of it.
  const openOn = useCallback((first: string) => {
    dropAhead();
    const { items, index, phase: now } = getRound();
    const open = roundOpen.current && now === 'round' && index < items.length;
    tapped.startOpening();
    Promise.resolve()
      .then(() => isIntroDone())
      .then(async (introDone) => (introDone ? { cards: await inTime(() => api.fetchRound(undefined, first), TAPPED_WAIT_MS), log: open ? [] : await sessionLog() } : null))
      .then(
        (got) => {
          const cards = got?.cards;
          if (cards?.[0]?.id !== first) return;
          if (open) return putFirst(cards[0]);
          // The tapped word replaces the stack, never the session's log (the end cards count from it).
          setRound(cards, 'today', 0, { log: got?.log });
          setOpenInTab(true);
        },
        () => {},
      )
      .finally(tapped.doneOpening);
  }, []);
  const tappedId = useTapped();
  useEffect(() => {
    const first = tapped.take();
    if (first) openOn(first);
  }, [tappedId, openOn]);
  const openingEnded = useOpeningEnded();
  const seenEnded = useRef(openingEnded);
  useEffect(() => {
    if (seenEnded.current === openingEnded) return;
    seenEnded.current = openingEnded;
    if (!roundOpen.current) load();
  }, [openingEnded, load]);

  const onFocus = useCallback(() => {
    const fromUseIt = backFromUseIt();
    if (tapped.isOpening()) return; // the tapped word loads the stack itself
    const { items, index, phase: now } = getRound();
    if (roundOpen.current) {
      // Back from the Kai tab, where Kai said its message: the widget card or the practice more page. Back from the
      // widget page: the practice more page.
      if (now === 'kaiOpen' || now === 'kai') return void afterKai();
      if (now === 'widgetOpen') return toMore();
      // The same card or the same page. Words made meanwhile join the end of the stream.
      if (now === 'round' && index < items.length && !fromUseIt)
        void Promise.resolve().then(() => api.fetchRoundItems()).then((r) => addToRound(r.items), () => {});
      if (now !== 'round' || index < items.length) return;
    }
    if (fromUseIt) return;
    load();
  }, [load, afterKai, toMore]);
  useFocusEffect(watchRounds); // "Rate the app": the phone's rating prompt after a good session (src/rate/ask.ts)
  // Another tab covers this one: what loads here holds the practice clock no more.
  const [inFront, setInFront] = useState(true);
  useFocusEffect(useCallback(() => (setInFront(true), () => setInFront(false)), []));
  useFocusEffect(onFocus);
  const loadingNow = inRound ? phase === 'kai' || phase === 'kaiOpen' || (phase === 'end' && going) : view.kind === 'loading' || view.kind === 'failed';
  usePracticeWait(inFront && loadingNow);
  const widgetUrl = useWidgetUrl();

  function closeWidgetCard() {
    void Promise.resolve().then(() => api.closeWidgetCard()).catch(() => {}); // not saved: it shows again another day
    toMore();
  }

  const dev = (
    <>
      {__DEV__ && widgetUrl ? (
        // Dev builds only: where a tap on the widget goes now (the Maestro flow opens this address).
        <Text testID="dev-widget-url" style={[type.caption, styles.dev]}>
          {widgetUrl}
        </Text>
      ) : null}
      {__DEV__ && me ? (
        // Dev builds only: lets the Maestro flows check that the guest user survives a restart.
        <Text testID="dev-user-id" style={[type.caption, styles.dev]}>
          {me.id}
        </Text>
      ) : null}
    </>
  );
  if (inRound && (phase === 'round' || (phase === 'end' && !going)))
    return (
      <View style={styles.fill}>
        <RoundScreen inTab inFront={inFront} onDone={onDone} onGoOn={goOn} onEmpty={onEmpty} />
      </View>
    );

  let middle: ReactNode;
  // The learner is in the Kai tab for Kai's message (or just back from it): the practice more page is on its way.
  // The same plant while the last end card's swipe asks what comes next.
  if (inRound && (phase === 'kai' || phase === 'kaiOpen' || phase === 'end')) middle = <Waiting label={t('review.home.loading')} />;
  else if (inRound && phase === 'more')
    middle = outOfMinutes(left) ? (
      <OutOfMinutesPage usedMinutes={usedMinutes} onStop={stopToday} />
    ) : (
      <MorePage left={left} onMore={(minutes, changed) => practiceMore('more', minutes, changed)} onStop={stopToday} />
    );
  else if (inRound && phase === 'done')
    // "See you tomorrow": calm, the day's numbers over 2.2 plants (never a 0), and a quiet way back.
    middle = <DonePage left={left} onMore={(minutes) => practiceMore('done', minutes)} />;
  else if (inRound && (phase === 'widget' || phase === 'widgetOpen'))
    // The widget setup card (Figma R1b), on the empty stack after a round. X: the next round.
    middle = (
      <>
        {/* Figma W1: Kai says hello from behind the butter card; the card has a small lock screen with a hard word. */}
        <View style={styles.widgetKai}>
          <Kai state="greeting" size={KAI_PEEK} />
        </View>
        <View testID="widget-card" style={styles.widgetCard}>
          <View testID="widget-phone" style={styles.widgetPhone} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text style={[type.title, styles.onGreen, styles.center]}>9:41</Text>
            <View style={styles.widgetWord}>
              <Text style={[type.smallStrong, styles.onGreen, styles.widgetWordText]} numberOfLines={1}>
                {getRound().cards.at(-1)?.word ?? ''}
              </Text>
              <PlantStage stage={1} size={PLANT_MIN} testID="widget-plant" hidden />
            </View>
          </View>
          <Text style={[type.heading, styles.ink, styles.center]}>{t(widgetTexts().title)}</Text>
          <Text style={[type.small, styles.text2, styles.center]}>{t('review.widgetCard.lineLong')}</Text>
          <View style={styles.widgetButton}>
            <ButtonPrimary
              label={t('review.widgetCard.button')}
              onPress={() => {
                setPhase('widgetOpen');
                router.push('/widget-how-to');
              }}
            />
          </View>
          <Pressable testID="widget-close" accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={closeWidgetCard} hitSlop={8} style={styles.widgetClose}>
            <Icon name="close" color={colors.text} />
          </Pressable>
        </View>
        {/* Figma W1: a quiet line under the card says what the X does. */}
        <Text style={[type.caption, styles.muted, styles.center, styles.widgetHint]}>{t('review.widgetCard.closeHint')}</Text>
      </>
    );
  else if (view.kind === 'failed')
    middle = (
      <LoadError
        withKai
        message={t('review.home.loadFailed')}
        onRetry={() => {
          setView({ kind: 'loading' });
          load();
        }}
      />
    );
  else if (view.kind === 'over')
    // Nothing more today (Figma RC4a, RC4b, without the card). Kai's message, if Kai has one, can still be read.
    middle = (
      <>
        <Kai state="allDone" size={view.today && (view.today.planted || view.today.watered) ? KAI_SMALL : KAI_SIZE} appear />
        <Text accessibilityRole="header" style={[type.headline, styles.ink, styles.center, styles.afterKai, styles.line]}>
          {t(view.soon ? 'review.roundCard.soon' : 'review.roundCard.allDone')}
        </Text>
        <Text style={[type.callout, styles.ink, styles.center]}>{t(view.soon ? 'review.roundCard.soonLine' : 'review.roundCard.allDoneLine')}</Text>
        {view.today ? <DayCounts {...view.today} /> : null}
        {notice ? (
          <View style={styles.button}>
            <ButtonPrimary label={t('review.kaiMessage.show')} onPress={toKai} />
          </View>
        ) : null}
      </>
    );
  else middle = <Waiting label={t('review.home.loading')} />;

  return (
    <View style={[styles.root, { paddingTop: insets.top + space[8] }]}>
      <View style={styles.middle}>
        {middle}
        {dev}
      </View>
    </View>
  );
}

// The learner's last pick of extra minutes, read from the phone (3 until it is read, and when there is none).
// `changed`: the learner tapped another number on this page (analytics: the kept pick or a new one).
function useMoreMinutes(): [number, (minutes: number) => void, boolean] {
  const [minutes, setMinutes] = useState<number>(MORE_DEFAULT);
  const [changed, setChanged] = useState(false);
  const picked = useRef(false);
  useEffect(() => {
    let on = true;
    void loadMoreMinutes().then((kept) => on && !picked.current && setMinutes(kept));
    return () => {
      on = false;
    };
  }, []);
  const pick = useCallback(
    (next: number) => {
      if (next !== minutes) {
        track('practice_more_minutes_picked', { minutes: next, before: minutes });
        setChanged(true);
      }
      picked.current = true;
      setMinutes(next);
      saveMoreMinutes(next);
    },
    [minutes],
  );
  return [minutes, pick, changed];
}

// A quiet green link under the page (Figma E3, E4): bigger than `TextLink`.
function PageLink({ label, onPress, small }: { label: string; onPress(): void; small?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={styles.pageLink}>
      <Text style={[small ? type.bodyStrong : type.bodyLargeStrong, styles.green, styles.center]}>{label}</Text>
    </Pressable>
  );
}

// The practice more page (specs/review/mobile, "Practice more"; Figma E3, 6150:4026): Kai cheers once, then rests;
// "Great work, <name>!", one big button, "How much time do you have?" with 2 · 3 · 4 minutes, and a quiet link.
// No counts. A tap on a choice changes the button's number and is kept on the phone for next time; it is extra time
// for now only (it never changes the daily minimum or the reminders).
// free-limits (Figma F1): for a limited learner only the choices that fit; with one choice left, no chips and no ask,
// and a quiet link to Pro under the page. `left`: free minutes left today; null = no limit (the page as before).
function MorePage({ left, onMore, onStop }: { left: number | null; onMore(minutes: number, changed: boolean): void; onStop(): void }) {
  const t = useT();
  const [pick, setPick, changed] = useMoreMinutes();
  const choices = moreChoices(left);
  const minutes = fitPick(pick, left);
  const shownLeft = useRef(left);
  useEffect(() => trackOneCopy('practice_more_shown', shownLeft.current === null ? {} : { left: shownLeft.current }), []);
  const name = useLearnerName();
  return (
    <>
      <Kai state="eager" size={KAI_SIZE} appear />
      <LangText accessibilityRole="header" style={[type.title, styles.ink, styles.center]}>
        {name ? t('review.more.title', { name }) : t('review.more.titleNoName')}
      </LangText>
      <Text style={[type.bodyLarge, styles.text2, styles.center]}>{left === null ? t('review.more.line') : t('review.free.left', { count: left })}</Text>
      <View style={styles.button}>
        <ButtonPrimary label={t('review.more.button', { minutes })} onPress={() => onMore(minutes, changed)} />
      </View>
      {choices.length > 1 ? (
        <>
      <Text style={[type.callout, styles.text2, styles.center]}>{t('review.more.ask')}</Text>
      <View testID="more-choices" accessibilityRole="radiogroup" accessibilityLabel={t('review.more.ask')} style={styles.choices}>
        {choices.map((n) => {
          const on = n === minutes;
          return (
            <Pressable
              key={n}
              testID={`more-choice-${n}`}
              accessibilityRole="radio"
              accessibilityLabel={t('review.more.choiceLabel', { count: n })}
              accessibilityState={{ selected: on, checked: on }}
              aria-selected={on}
              onPress={() => setPick(n)}
              style={[styles.choice, on && styles.choiceOn]}>
              <Text style={[type.bodyStrong, on ? styles.green : styles.ink]}>{t('review.more.choice', { minutes: n })}</Text>
            </Pressable>
          );
        })}
      </View>
        </>
      ) : null}
      <PageLink label={t('review.more.done')} onPress={onStop} />
      {left !== null ? <PageLink small label={t('review.free.moreLink')} onPress={() => void tryPro('minutes_link')} /> : null}
      {/* Build 18 (item 121), b20: over the more page after a goal, Kai may ask once if he can send one word a day. */}
      <ReminderAsk />
    </>
  );
}

// "I'm done for today" (specs/review/mobile, "Done for today"; Figma E4, 6150:4142): Kai awake and happy, waving
// (never asleep: the learner is still here), "See you tomorrow!", the day's planted and watered numbers, small (the
// server's; never a 0), and a quiet "Practice more" that starts a session of the learner's last pick.
function DonePage({ left, onMore }: { left: number | null; onMore(minutes: number): void }) {
  const t = useT();
  const [pick] = useMoreMinutes();
  const minutes = fitPick(pick, left);
  const [today, setToday] = useState<DayNumbers | null>(null);
  useEffect(() => {
    let on = true;
    void Promise.resolve()
      .then(() => api.fetchSummary())
      .then((s) => on && setToday(dayNumbers(s?.today)))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, []);
  return (
    <>
      <Kai state="greeting" size={KAI_SIZE} appear />
      <Text accessibilityRole="header" style={[type.title, styles.ink, styles.center]}>
        {t('review.done.title')}
      </Text>
      {today ? <DayTotals {...today} /> : null}
      {outOfMinutes(left) ? (
        // free-limits (Figma F3): no free minutes left: a quiet way to Pro in place of "Practice more".
        <PageLink label={t('review.free.doneLink')} onPress={() => void tryPro('done_link')} />
      ) : (
        <PageLink label={t('review.done.more')} onPress={() => onMore(minutes)} />
      )}
    </>
  );
}

// The learner's name from the profile ('' until it is read, or when there is none).
function useLearnerName(): string {
  const [name, setName] = useState('');
  useEffect(() => {
    let on = true;
    void Promise.resolve()
      .then(() => api.fetchProfile())
      .then((p) => on && setName((p?.name ?? '').trim()))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, []);
  return name;
}

// free-limits (Figma F2, "7 · Free version"): today's free minutes are used. Kai celebrates (the learner did well),
// "Try Pro free for 7 days" opens the paywall, "See you tomorrow" opens the done page. A purchase brings the choices back
// (the access store changes, and the more page shows). `from`: what led here (analytics).
// `outFrom`: set by the Practice button's start just before the page opens; read once when the page opens.
let outFrom: 'more_page' | 'practice_button' = 'more_page';
function OutOfMinutesPage({ usedMinutes, onStop }: { usedMinutes: number; onStop(): void }) {
  const t = useT();
  const name = useLearnerName();
  const [seen] = useState(() => ({ from: outFrom, usedMinutes }));
  useEffect(() => {
    outFrom = 'more_page';
    track('free_limit_reached', { minutes_used: seen.usedMinutes, from: seen.from });
  }, [seen]);
  const perDay = useAccess()?.limits.practiceMinutesPerDay ?? 4;
  return (
    <>
      <Kai state="celebrate" size={KAI_SIZE} appear />
      <LangText accessibilityRole="header" style={[type.title, styles.ink, styles.center]}>
        {name ? t('review.more.title', { name }) : t('review.more.titleNoName')}
      </LangText>
      <Text style={[type.bodyLarge, styles.text2, styles.center, styles.line]}>{t('review.free.used', { minutes: perDay })}</Text>
      <View style={styles.button}>
        <ButtonPrimary label={t('review.free.tryPro')} onPress={() => void tryPro('minutes_used')} />
      </View>
      <PageLink label={t('review.free.tomorrow')} onPress={onStop} />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  root: {
    flex: 1,
    backgroundColor: colors.canvas,
    paddingHorizontal: layout.sideMargin,
    paddingBottom: layout.tabBarClearance + space[16],
  },
  middle: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space[12],
  },
  afterKai: { marginTop: space[24] },
  button: { alignSelf: "stretch", marginTop: space[24] },
  // Figma E3: three pills side by side; the chosen one is light green with a green edge.
  choices: { flexDirection: "row", justifyContent: "center", gap: space[8] },
  choice: { minWidth: 72, height: layout.minTapTarget, paddingHorizontal: space[16], alignItems: "center", justifyContent: "center", borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.surface },
  choiceOn: { borderColor: colors.button, backgroundColor: green.pale },
  pageLink: { minHeight: layout.minTapTarget, alignItems: "center", justifyContent: "center", marginTop: space[8] },
  green: { color: colors.button },
  line: { maxWidth: 300 },
  // Figma W1: a butter card (24 round, 24 inside, 14 between) with the Paper/Lifted shadow; Kai peeks over its top.
  widgetKai: { alignSelf: "flex-end", marginRight: space[24], marginBottom: -space[32], zIndex: 0 },
  widgetCard: { alignSelf: "stretch", alignItems: "center", gap: 14, padding: space[24], borderRadius: radius.card, backgroundColor: ochre.butter, ...lift, shadowOpacity: 0.15, zIndex: 1 },
  widgetPhone: { width: 132, height: 170, borderRadius: 22, backgroundColor: green.deep, paddingTop: 22, paddingHorizontal: 14, gap: 22, overflow: "hidden" },
  widgetWord: { height: 50, flexDirection: "row", alignItems: "center", gap: space[4], paddingHorizontal: 10, borderRadius: space[12], backgroundColor: green.forest },
  widgetWordText: { flexShrink: 1 },
  widgetClose: { position: "absolute", top: space[8], right: space[8], width: CLOSE, height: CLOSE, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, ...sheetShadow },
  widgetButton: { alignSelf: "stretch" },
  onGreen: { color: colors.white },
  ink: { color: colors.text },
  text2: { color: colors.text2 },
  white: { color: colors.white },
  center: { textAlign: "center" },
  muted: { color: colors.muted },
  widgetHint: { marginTop: space[16] },
  dev: { color: colors.subtle },
});
