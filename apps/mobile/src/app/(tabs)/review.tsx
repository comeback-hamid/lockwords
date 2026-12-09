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
import { LoadError, Loading } from "@/components/load-state";
import { Kai } from "@/kai/kai";
import * as KeyStore from '@/platform/key-store';
import { preloadPictures } from "@/review/flashcard";
import { askTutorial } from "@/review/first-round";
import { isIntroDone } from "@/review/intro";
import { loadKaiNotice, useKaiNotice } from "@/review/kai-notice";
import { appNow, syncDevClock } from "@/review/dev-clock";
import { readKept, reopen, reviewDayOf, startKeeping } from "@/review/round-keeper";
import { addToRound, backFromUseIt, getRound, nextFromRest, putFirst, setOpenInTab, setPhase, setRound, startRounds, useOpenInTab, useRound } from "@/review/round-store";
import type { Round } from "@/review/types";
import { colors, layout, radius, space, type } from "@/theme/theme";
import { widgetSetupShown, widgetTexts } from "@/widgets/how-to";
import { getInstalled } from "@/widgets/installed";
import { syncWidget, useWidgetUrl } from "@/widgets/sync";
import { tapped, useOpeningEnded, useTapped } from "@/widgets/tapped";

const KAI_SIZE = 224;
const KAI_SMALL = 168;
const PRELOAD_FIRST = 3; // the pictures of the next round's first cards are loaded while the round card shows
// The review day the widget setup card was last shown between rounds: once a day at most (listed in SECURE_KEYS).
export const WIDGET_CARD_DAY = 'lockwords.widgetCardDay';

// Not a round: loading, a load that failed, or nothing more today (the next words are being made, or all done).
type TabView = { kind: 'loading' } | { kind: 'failed' } | { kind: 'over'; soon: boolean };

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

  const over = useCallback((soon: boolean) => {
    setOpenInTab(false);
    setView({ kind: 'over', soon });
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
    const { rest, info } = getRound();
    // Not when the next round is the rest of this answer, or when nothing more comes today (the card cannot be swiped).
    if (rest.length || info.canContinue === false) return void (early.current = null);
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
    // Figma KM1: the empty stack, Kai, and the message waiting.
    middle = (
      <>
        <Kai state="speaking" size={KAI_SIZE} />
        <Text accessibilityRole="header" style={[type.title, styles.ink, styles.center, styles.afterKai]}>
          {t('review.kaiMessage.title')}
        </Text>
        <View style={styles.button}>
          <ButtonPrimary
            label={t('review.kaiMessage.show')}
            onPress={() => {
              setPhase('kaiOpen');
              router.push('/review/kai-notice');
            }}
          />
        </View>
        {retryNext}
      </>
    );
  else if (inRound && (phase === 'widget' || phase === 'widgetOpen'))
    // The widget setup card (Figma R1b), on the empty stack after a round. X: the next round.
    middle = (
      <>
        <Kai state="idle" size={KAI_SMALL} />
        <View testID="widget-card" style={styles.widgetCard}>
          <View style={styles.widgetHead}>
            <View style={styles.widgetIcon}>
              <Icon name="lock" color={colors.text2} />
            </View>
            <View style={styles.widgetText}>
              <Text style={[type.bodyStrong, styles.ink]}>{t(widgetTexts().title)}</Text>
              <Text style={[type.callout, styles.text2]}>{t('review.widgetCard.line')}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={closeWidgetCard} hitSlop={12} style={styles.widgetClose}>
              <Icon name="close" color={colors.muted} />
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('review.widgetCard.button')}
            onPress={() => {
              setPhase('widgetOpen');
              router.push('/widget-how-to');
            }}
            style={({ pressed }) => [styles.widgetButton, pressed && styles.widgetButtonPressed]}
          >
            <Text style={[type.calloutMedium, styles.white]}>{t('review.widgetCard.button')}</Text>
          </Pressable>
        </View>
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
        <Kai state="allDone" size={KAI_SIZE} />
        <Text accessibilityRole="header" style={[type.headline, styles.ink, styles.center, styles.afterKai, styles.line]}>
          {t(view.soon ? 'review.roundCard.soon' : 'review.roundCard.allDone')}
        </Text>
        <Text style={[type.callout, styles.ink, styles.center]}>{t(view.soon ? 'review.roundCard.soonLine' : 'review.roundCard.allDoneLine')}</Text>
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
  widgetCard: { alignSelf: "stretch", gap: space[12], padding: space[16], marginTop: space[24], borderRadius: radius.card, backgroundColor: colors.greenBg },
  widgetHead: { flexDirection: "row", alignItems: "flex-start", gap: space[12] },
  widgetIcon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  widgetText: { flex: 1, gap: space[4] },
  widgetClose: { width: space[24], height: space[24], alignItems: "center", justifyContent: "center" },
  widgetButton: { height: layout.minTapTarget, alignItems: "center", justifyContent: "center", borderRadius: radius.control, backgroundColor: colors.button },
  widgetButtonPressed: { backgroundColor: colors.buttonPressed },
  ink: { color: colors.text },
  text2: { color: colors.text2 },
  white: { color: colors.white },
  center: { textAlign: "center" },
  dev: { color: colors.subtle },
});
