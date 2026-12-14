import { Text } from "@/components/app-text";
import { useT } from '@/i18n';
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import RoundScreen from "@/app/review/round";
import { api } from "@/auth/boot";
import { useMe } from "@/auth/me-store";
import { ButtonPrimary, TextLink } from "@/components/button";
import { Icon } from "@/components/icon";
import { LoadError, Loading } from "@/components/load-state";
import { PLANT_MIN, PlantStage } from "@/components/plant-stage";
import { Kai } from "@/kai/kai";
import * as KeyStore from '@/platform/key-store';
import { askTutorial } from "@/review/first-round";
import { isIntroDone } from "@/review/intro";
import { startKaiNotice } from "@/kai-tab/start";
import { isKaiNoticeUnread, loadKaiNotice, useKaiNotice } from "@/review/kai-notice";
import { DayCounts, type DayNumbers } from "@/review/day-counts";
import { appNow, syncDevClock } from "@/review/dev-clock";
import { dayNumbers } from "@/review/day-counts";
import { watchRounds } from "@/rate/ask";
import { readKept, reopen, reviewDayOf, startKeeping } from "@/review/round-keeper";
import { addToRound, backFromUseIt, getRound, newSessionLog, putFirst, setOpenInTab, setPhase, setRound, startRounds, useOpenInTab, useRound } from "@/review/round-store";
import { track } from "@/analytics";
import { doneToday, fromServer, loadPractice, moreSession, practiceState, toMorePage, usePractice } from "@/practice/session";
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
async function reopenKept(): Promise<boolean> {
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
    // "Next" answers are read again with the next answer, today's with today's.
    const server = kept.source === 'next' ? await api.nextRound() : await api.fetchRoundItems();
    const open = reopen(kept, server);
    if (!open) return false;
    setRound([...open.items, ...open.rest], kept.source, open.index, { info: kept.info, log: kept.log });
    return true;
  } catch {
    return false; // no connection: the tab loads as usual and says so
  }
}

// The day's practice time and minutes: the phone's kept value and the server's, the larger wins.
async function readPractice() {
  await loadPractice();
  try {
    fromServer(await api.fetchSummary());
  } catch {
    // The phone's own count goes on.
  }
}

// The widget setup card shows after the goal when the server says the widget is not set up and it was not shown
// today. Asking marks today.
export async function widgetCardDue(): Promise<boolean> {
  if (!widgetSetupShown()) return false; // web: no widgets
  try {
    const home = await api.fetchReviewHome();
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
  const practice = usePractice();
  // Whether the stack is on screen lives in the round store, so every copy of this screen agrees.
  const inRound = useOpenInTab();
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
      if (await reopenKept()) {
        if (!stillMine()) return;
        // The practice more page or the done page wins over a stack kept from before the goal.
        if ((stage === 'more' || stage === 'done') && getRound().phase === 'round') setPhase(stage);
        return setOpenInTab(true);
      }
      try {
        const today = await api.fetchRoundItems();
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
        const next = await api.nextRound();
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
    })();
  }, [router, over]);

  // The practice more page (after the end cards, Kai's message and the widget card).
  const toMore = useCallback(() => {
    toMorePage();
    setPhase('more', null);
  }, []);
  // "Practice for N more minutes" (and "Practice more" on the done page): a new session at 0:00; the items that waited
  // come first (the stream asks the server when none waits).
  const practiceMore = useCallback((from: 'more' | 'done') => {
    track('practice_more_tapped', { minutes: practiceState().minutes, from });
    moreSession();
    newSessionLog();
    setPhase('round', null);
    setOpenInTab(true);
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
    if (move === 'start') practiceMore(phase === 'done' ? 'done' : 'more');
  }, [startAsked, inRound, phase, view.kind, practiceMore]);
  // After Kai's message: the widget card when it is due, else the practice more page.
  const afterKai = useCallback(async () => {
    if (await widgetCardDue()) return setPhase('widget');
    toMore();
  }, [toMore]);
  // Kai's message is said in the Kai tab's chat (item 114): the tab starts with it.
  const toKai = useCallback(() => {
    startKaiNotice();
    router.navigate('/(tabs)/kai');
  }, [router]);
  // The last end card was swiped or tapped. Kai has a message the learner has not read: off to the Kai tab, once per
  // message. One that was read there and not answered waits there (the line on top of the Kai tab).
  const goOn = useCallback(() => {
    void (async () => {
      const message = await loadKaiNotice();
      if (message && isKaiNoticeUnread(message)) {
        setPhase('kaiOpen');
        return toKai();
      }
      await afterKai();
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
      .then((introDone) => (introDone ? api.fetchRound(undefined, first) : null))
      .then(
        (cards) => {
          if (cards?.[0]?.id !== first) return;
          if (open) return putFirst(cards[0]);
          setRound(cards);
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
  useFocusEffect(onFocus);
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
  if (inRound && (phase === 'round' || phase === 'end'))
    return (
      <View style={styles.fill}>
        <RoundScreen inTab onDone={onDone} onGoOn={goOn} onEmpty={onEmpty} />
      </View>
    );

  let middle: ReactNode;
  // The learner is in the Kai tab for Kai's message (or just back from it): the practice more page is on its way.
  if (inRound && (phase === 'kai' || phase === 'kaiOpen')) middle = <Loading label={t('review.home.loading')} />;
  else if (inRound && phase === 'more')
    // The practice more page (specs/review/mobile): Kai cheers once, then rests; one big button and a quiet link. No counts.
    middle = (
      <>
        <Kai state="eager" size={KAI_SIZE} appear />
        <View style={styles.button}>
          <ButtonPrimary label={t('review.more.button', { minutes: practice.minutes })} onPress={() => practiceMore('more')} />
        </View>
        <TextLink label={t('review.more.done')} onPress={stopToday} />
        {/* Build 18 (item 121), b20: over the more page after a goal, Kai may ask once if he can send one word a day. */}
        <ReminderAsk />
      </>
    );
  else if (inRound && phase === 'done')
    // "See you tomorrow": calm, the day's numbers over 2.2 plants (never a 0), and a quiet way back.
    middle = <DonePage onMore={() => practiceMore('done')} />;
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
  else middle = <Loading label={t('review.home.loading')} />;

  return (
    <View style={[styles.root, { paddingTop: insets.top + space[8] }]}>
      <View style={styles.middle}>
        {middle}
        {dev}
      </View>
    </View>
  );
}

// "I'm done for today" (specs/review/mobile, "Done for today"): Kai says goodnight, "See you tomorrow", the day's planted
// and watered numbers (the server's; each over a 2.2 plant, never a 0) and a quiet "Practice more".
function DonePage({ onMore }: { onMore(): void }) {
  const t = useT();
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
      <Kai state="goodnight" size={today && (today.planted || today.watered) ? KAI_SMALL : KAI_SIZE} appear />
      <Text accessibilityRole="header" style={[type.headline, styles.ink, styles.center, styles.afterKai]}>
        {t('review.done.title')}
      </Text>
      {today ? <DayCounts {...today} seedsLine={false} /> : null}
      <TextLink label={t('review.done.more')} onPress={onMore} />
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
