import { Text } from "@/components/app-text";
import { useT } from '@/i18n';
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import RoundScreen from "@/app/review/round";
import { api } from "@/auth/boot";
import { useMe } from "@/auth/me-store";
import { ButtonPrimary } from "@/components/button";
import { Icon } from "@/components/icon";
import { LoadError, Loading } from "@/components/load-state";
import { PlantStage } from "@/components/plant-stage";
import { Kai } from "@/kai/kai";
import * as KeyStore from '@/platform/key-store';
import { preloadPictures } from "@/review/flashcard";
import { askTutorial } from "@/review/first-round";
import { isIntroDone } from "@/review/intro";
import { loadKaiNotice, useKaiNotice } from "@/review/kai-notice";
import { DayCounts, type DayNumbers } from "@/review/day-counts";
import { appNow, syncDevClock } from "@/review/dev-clock";
import { dayNumbers } from "@/review/round-end";
import { readKept, reopen, reviewDayOf, startKeeping } from "@/review/round-keeper";
import { addToRound, backFromUseIt, getRound, joinNext, nextFromRest, putFirst, restOpens, setOpenInTab, setPhase, setRound, startRounds, useOpenInTab, useRound } from "@/review/round-store";
import { ROUND_MIN } from "@/review/rounds";
import type { Round } from "@/review/types";
import { colors, green, layout, levelColors, lift, ochre, radius, sheetShadow, space, type } from "@/theme/theme";
import { widgetSetupShown, widgetTexts } from "@/widgets/how-to";
import { getInstalled } from "@/widgets/installed";
import { syncWidget, useWidgetUrl } from "@/widgets/sync";
import { tapped, useOpeningEnded, useTapped } from "@/widgets/tapped";

const KAI_SIZE = 224;
const KAI_SMALL = 150; // the day-end screen with its two big numbers under Kai
const KAI_MESSAGE = 210; // Figma KM1: Kai speaking, 210 wide, over the hills
const KAI_PEEK = 150; // Figma W1: Kai says hello from behind the widget card
const HILLS = 260; // Figma KM1: "Paper hills", 393 x 260, behind the button
const CLOSE = 44; // Figma W1: the round close button on the card
const PRELOAD_FIRST = 3; // the pictures of the next round's first cards are loaded while the round card shows
// The review day the widget setup card was last shown between rounds: once a day at most (listed in SECURE_KEYS).
export const WIDGET_CARD_DAY = 'lockwords.widgetCardDay';

// Not a round: loading, a load that failed, or nothing more today (the next words are being made, or all done).
type TabView = { kind: 'loading' } | { kind: 'failed' } | { kind: 'over'; soon: boolean; today?: DayNumbers | null };

// Review tab (round 4, docs/v2/round-4.md part A): the tab is always the stack. No Start, Done or Continue screens.
// The server's list is cut into rounds of 10 to 15 (round-store.ts). The last card of every round is the round card
// (Figma RC1 to RC4b). A swipe on it goes on: Kai's message first when Kai has one (Figma KM1: the empty stack with Kai
// and "Show message"; the chat, KM2 and KM3, opens on top and closing it starts the next round), then the widget setup
// card once a day while the widget is not set up, then the next round. Nothing more today: Kai and one line.
// Coming back (another tab, a restart) opens the same card, the same round card or Kai's message (round-keeper.ts).

// The round kept on the phone, put back in the store. false = none (or not before the first round is finished:
// that round is the onboarding practice, with its own full screen).
async function reopenKept(): Promise<boolean> {
  try {
    const kept = await readKept();
    if (!kept || !(await isIntroDone())) return false;
    const phase = kept.phase ?? 'round';
    if (phase !== 'round') {
      // Between rounds. A round card that says "nothing more today" is not kept: the tab says what is true now.
      if (phase === 'end' && kept.end?.kind !== 'more') return false;
      // A chat or the widget page that was open is not: the tab shows what opened it again.
      const back = phase === 'kaiOpen' ? 'kai' : phase === 'widgetOpen' ? 'widget' : phase;
      setRound(kept.items, kept.source, kept.index, { rest: kept.rest, info: kept.info, log: kept.log, phase: back, end: kept.end });
      if (back === 'kai') void loadKaiNotice();
      return true;
    }
    // "Next" rounds are read again with the next round, today's with today's.
    const server = kept.source === 'next' ? await api.nextRound() : await api.fetchRoundItems();
    const open = reopen(kept, server);
    if (!open) return false;
    const fresh = open.index === 0 && kept.index > 0; // the round on screen was done elsewhere: the next one opens
    setRound(open.items, kept.source, open.index, { rest: open.rest, info: kept.info, log: fresh ? [] : kept.log });
    return true;
  } catch {
    return false; // no connection: the tab loads as usual and says so
  }
}

// The widget setup card shows between rounds when the server says the widget is not set up and it was not shown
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
  const [moreFailed, setMoreFailed] = useState(false);
  // The next round is asked for after a swipe on the round card: the tab says it is loading (it took about 30 s in the
  // walkthrough of 2026-12-08, and the round screen showed an empty card under an old "Swipe to continue").
  const [nextLoading, setNextLoading] = useState(false);
  const notice = useKaiNotice();
  const { phase } = useRound();
  // Whether the stack is on screen lives in the round store, so every copy of this screen agrees.
  const inRound = useOpenInTab();
  useEffect(() => startKeeping(), []); // the open round is kept on the phone (round 3, part B; round 4, A5)
  const roundOpen = useRef(false);
  useEffect(() => {
    roundOpen.current = inRound;
  }, [inRound]);
  const tutorialPushed = useRef(false);
  // The next round, asked for when a round ends (see askEarly).
  const early = useRef<{ next: Promise<Round | null> } | null>(null);

  // Nothing more today. Build 12 (item 96): the screen shows what was planted and watered today; the numbers come a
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
    early.current = null;
    void syncWidget(); // the hard words may have changed: the widget gets its new plan
    const mine = ++loads.current;
    const taps = tapped.opened();
    const stillMine = () => mine === loads.current && taps === tapped.opened();
    void (async () => {
      await syncDevClock(); // dev builds on the local stack only: the server's moved review day (dev-clock.ts)
      if (await reopenKept()) {
        if (stillMine()) setOpenInTab(true);
        return;
      }
      try {
        const today = await api.fetchRoundItems();
        if (!stillMine()) return;
        if (today.items.length) {
          if (!(await isIntroDone())) {
            // The onboarding practice was left before its end: it opens again full screen, with its tutorial.
            setRound(today.items);
            setView({ kind: 'loading' });
            if (tutorialPushed.current) return;
            tutorialPushed.current = true;
            askTutorial(today.items);
            return router.push('/review/round');
          }
          startRounds(today, 'today');
          return setOpenInTab(true);
        }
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

  // The next round is asked for as soon as a round is done, while the round card shows (and its pictures are loaded):
  // the swipe on the round card then opens it at once. Asking the server again gives the same round back, so an early
  // answer is safe to use. It is dropped when the round on screen changes in another way (a widget tap, a reload).
  const askEarly = useCallback(() => {
    const { info } = getRound();
    // Not when the next round is the rest of this answer, or when nothing more comes today (the card cannot be swiped).
    // Item 128: a few items that wait are not a round of their own, so the server's next round is asked for.
    if (restOpens() || info.canContinue === false) return void (early.current = null);
    const next = api.nextRound().then(
      (r) => (preloadPictures(r.items.slice(0, PRELOAD_FIRST).map((i) => (i.card as { imageUrl?: string | null }).imageUrl)), r),
      () => null,
    );
    early.current = { next };
  }, []);

  // The next round: the next piece of the server's last answer, else the server's next round.
  const asking = useRef(false);
  const goNext = useCallback(async () => {
    if (asking.current) return; // a double swipe asks once
    asking.current = true;
    setMoreFailed(false);
    try {
      if (nextFromRest()) return;
      setNextLoading(true);
      const asked = early.current?.next;
      early.current = null;
      const next = (asked && (await asked)) || (await api.nextRound());
      if (next.items.length) return startRounds(next, 'next');
      if (nextFromRest(true)) return; // item 128: the server has no more, so the few items that waited are the round
      over(!!next.wordsMaking);
    } catch {
      setMoreFailed(true);
    } finally {
      asking.current = false;
      setNextLoading(false);
    }
  }, [over]);
  // After Kai's message: the widget card when it is due, else the next round.
  const afterKai = useCallback(async () => {
    if (await widgetCardDue()) return setPhase('widget');
    await goNext();
  }, [goNext]);
  // The round card was swiped or tapped.
  const goOn = useCallback(() => {
    void (async () => {
      if (await loadKaiNotice()) return setPhase('kai');
      await afterKai();
    })();
  }, [afterKai]);
  // The round is done: Kai's message is read early, so the swipe on the round card does not wait for it. The widget gets
  // its new plan now: the hard words of this round go to the lock screen without waiting for the app to open again.
  const onDone = useCallback(() => {
    void syncWidget();
    void loadKaiNotice();
    askEarly();
  }, [askEarly]);

  // A tap on the widget: the round opens at once, with the tapped word as the first card. With a round open, on top of it.
  const openOn = useCallback((first: string) => {
    early.current = null;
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
          // Item 128: with only a few of today's cards behind it (none when today's round is done) the tapped word
          // was a round of 1 to 3. The server's next round joins it, so the round card comes after a full round.
          if (cards.length < ROUND_MIN) void Promise.resolve().then(() => api.nextRound()).then(joinNext, () => {});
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
    if (tapped.isOpening()) return; // the tapped word loads the round itself
    const { items, index, phase: now } = getRound();
    if (roundOpen.current) {
      // Back from Kai's chat: the next round (or the widget card first). Back from the widget page: the next round.
      if (now === 'kaiOpen') return void afterKai();
      if (now === 'widgetOpen') return void goNext();
      // Kai's message waits, but it may have been answered from the Decks Kai button: then it is gone, and we go on.
      if (now === 'kai')
        return void Promise.resolve()
          .then(() => loadKaiNotice())
          .then((n) => (n ? undefined : afterKai()), () => {});
      // The same card or the same round card. Words made meanwhile wait for the next rounds.
      if (now === 'round' && index < items.length && !fromUseIt)
        void Promise.resolve().then(() => api.fetchRoundItems()).then((r) => addToRound(r.items), () => {});
      if (now !== 'round' || index < items.length) return;
    }
    if (fromUseIt) return;
    load();
  }, [load, afterKai, goNext]);
  useFocusEffect(onFocus);
  const widgetUrl = useWidgetUrl();

  function closeWidgetCard() {
    void Promise.resolve().then(() => api.closeWidgetCard()).catch(() => {}); // not saved: it shows again another day
    void goNext();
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
  const retryNext = moreFailed ? <LoadError message={t('review.home.loadFailed')} onRetry={() => void goNext()} /> : null;

  if (inRound && (phase === 'round' || (phase === 'end' && !nextLoading)))
    return (
      <View style={styles.fill}>
        <RoundScreen inTab onDone={onDone} onGoOn={goOn} />
        {retryNext ? <View style={styles.retry}>{retryNext}</View> : null}
      </View>
    );

  let middle: ReactNode;
  if (nextLoading) middle = <Loading label={t('review.home.loading')} />;
  else if (inRound && (phase === 'kai' || phase === 'kaiOpen'))
    // Figma KM1: the title at the top, Kai speaking in the middle, soft green hills at the bottom with the button on them.
    return (
      <View testID="kai-message" style={[styles.root, styles.message, { paddingTop: insets.top + space[48] }]}>
        <PaperHills />
        <Text accessibilityRole="header" style={[type.title, styles.ink, styles.center]}>
          {t('review.kaiMessage.title')}
        </Text>
        <View style={styles.messageKai}>
          <Kai state="speaking" size={KAI_MESSAGE} appear />
        </View>
        <ButtonPrimary
          label={t('review.kaiMessage.show')}
          onPress={() => {
            setPhase('kaiOpen');
            router.push('/review/kai-notice');
          }}
        />
        {retryNext}
      </View>
    );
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
              <PlantStage stage={1} size={space[16]} testID="widget-plant" hidden bare />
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
        {retryNext}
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
            <ButtonPrimary label={t('review.kaiMessage.show')} onPress={() => router.push('/review/kai-notice')} />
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

const styles = StyleSheet.create({
  fill: { flex: 1 },
  retry: { position: "absolute", left: layout.sideMargin, right: layout.sideMargin, bottom: layout.tabBarClearance + space[16] },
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
  // Figma KM1: the hills sit behind the button, from the bottom of the page.
  message: { justifyContent: "space-between", overflow: "hidden" },
  messageKai: { flex: 1, alignItems: "center", justifyContent: "center" },
  hills: { position: "absolute", left: 0, right: 0, bottom: 0, height: HILLS },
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

// Figma KM1 "Paper hills": soft green hills from the bottom of the page, drawn on a 393 x 260 box that stretches to the width.
function PaperHills() {
  return (
    <View testID="paper-hills" style={styles.hills} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 393 260" preserveAspectRatio="none">
        <Path d="M0 60 C 80 10, 170 20, 260 50 S 360 60, 393 30 L 393 260 L 0 260 Z" fill={green.mint} />
        <Path d="M0 110 C 90 80, 200 100, 280 110 S 360 110, 393 100 L 393 260 L 0 260 Z" fill={green.pale} />
        <Path d="M0 165 C 100 145, 210 160, 300 165 S 370 160, 393 155 L 393 260 L 0 260 Z" fill={levelColors[2]} />
      </Svg>
    </View>
  );
}
