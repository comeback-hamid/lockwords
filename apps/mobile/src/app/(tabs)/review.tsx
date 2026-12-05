import { Text } from "@/components/app-text";
import { useT } from '@/i18n';
import { shownTitle } from '@/i18n/app-language';
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { ReviewSummary } from "@/api/client";
import RoundScreen from "@/app/review/round";
import { api } from "@/auth/boot";
import { useMe } from "@/auth/me-store";
import { ButtonPrimary } from "@/components/button";
import { Icon } from "@/components/icon";
import { LangText } from "@/components/lang-text";
import { LevelChain } from "@/components/level-chain";
import { LoadError, Loading } from "@/components/load-state";
import { Kai } from "@/kai/kai";
import { askTutorial } from "@/review/first-round";
import { isIntroDone } from "@/review/intro";
import { getKaiNotice, loadKaiNotice, useKaiNotice } from "@/review/kai-notice";
import { readKept, reopen, startKeeping } from "@/review/round-keeper";
import { addToRound, backFromUseIt, getRound, putFirst, setOpenInTab, setRound, useOpenInTab, type RoundSource } from "@/review/round-store";
import type { ReviewHome, Round, RoundItem } from "@/review/types";
import { colors, layout, radius, space, type } from "@/theme/theme";
import { widgetTexts } from "@/widgets/how-to";
import { useInstalledWidgets } from "@/widgets/installed";
import { syncWidget, useWidgetUrl } from "@/widgets/sync";
import { tapped, useOpeningEnded, useTapped } from "@/widgets/tapped";

const KAI_SIZE = 224; // Figma R1: Kai is about 150 wide with its cards; 8 points per Kai unit
const KAI_SMALL = 168;
const NOTICE_AGAIN_MS = [1500, 5000]; // Kai's notice was not there yet: when to ask again
const KAI_LINE = 64; // Kai in the line "Kai has something to say"

// Review tab (V2): Review home (Figma R1, R1b: what waits today, as two numbers), the round itself (A3–A7 and the
// quick checks, the tab bar stays), or the done screen (A9). The server says every number; nothing is counted here.
// Round 2 (docs/v2/round-2.md, part 6): after the first round of the day the one main button is "Continue". It opens
// the next round (practice of the round before, then 5 new words), again and again, while the server says there is one.
// The round kept on the phone (round 3, part B), made true with what the server has now; null = none to open.
// Not before the first round is finished: that round is the onboarding practice, with its own full screen.
async function reopenKept(): Promise<{ items: RoundItem[]; index: number; source: RoundSource } | null> {
  try {
    const kept = await readKept();
    if (!kept || !(await isIntroDone())) return null;
    // "Continue" gives the open next round back as long as it is not finished; else it is today's own round.
    const server = kept.source === 'next' ? await api.nextRound() : await api.fetchRoundItems();
    const open = reopen(kept, server);
    return open && { ...open, source: kept.source };
  } catch {
    return null; // no connection: the screen loads as usual and says so
  }
}

export default function ReviewScreen() {
  const t = useT();
  const router = useRouter();
  const me = useMe();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<{
    round: Round | null;
    home: ReviewHome | null;
    summary: ReviewSummary | null;
    failed: boolean;
  }>({ round: null, home: null, summary: null, failed: false });
  // The widget setup card was closed here (the server is told; until its answer is read again, this hides it).
  const [cardClosed, setCardClosed] = useState(false);
  const installed = useInstalledWidgets(); // a widget found on the phone: the card goes at once, before the server knows
  const [moreFailed, setMoreFailed] = useState(false);
  const asking = useRef(false); // the next round is being asked for
  const notice = useKaiNotice();
  // Whether the round is on screen lives in the round store, so every copy of this screen agrees (see there).
  const inRound = useOpenInTab();
  const setInRound = setOpenInTab;
  useEffect(() => startKeeping(), []); // the open round is kept on the phone from now on (round 3, part B)

  // Loads every time the tab comes into view, so a finished or left round shows what is true now.
  // `afterRound`: the round just ended here. Its (empty) screen stays until the new numbers are in, so the old
  // start screen does not flash by.
  const loads = useRef(0);
  const load = useCallback((afterRound = false) => {
    if (!afterRound) setInRound(false);
    void syncWidget(); // the hard words may have changed (a round, a removed word): the widget gets its new plan
    // The summary (name, streak, today's numbers) is an extra: without it the screen still works.
    const summary = Promise.resolve()
      .then(() => api.fetchSummary())
      .catch(() => null);
    // A tap on the widget that comes while this load runs wins: this load's answer is then dropped.
    const mine = ++loads.current;
    const taps = tapped.opened();
    const stillMine = () => mine === loads.current && taps === tapped.opened();
    const home = () =>
      Promise.all([api.fetchRoundItems(), api.fetchReviewHome(), summary])
        .then(
          ([round, home, s]) => stillMine() && setState({ round, home, summary: s, failed: false }),
          () => stillMine() && setState({ round: null, home: null, summary: null, failed: true }),
        )
        .then(() => stillMine() && setInRound(false));
    // Round 3, part B: a round left in the middle (the app was closed, the phone restarted) opens again at its next item.
    void (afterRound ? Promise.resolve(null) : reopenKept()).then((open) => {
      if (!stillMine()) return;
      if (!open) return void home();
      setRound(open.items, open.source, open.index);
      setInRound(true);
    });
  }, [setInRound]);
  // A round that is open stays open (Hamid, 2026-11-25): coming back from another tab, from Use it or from outside
  // the app shows the same card, with the bar where it was. Words made meanwhile join at the end of the round.
  // Only when no round is open does the tab load again.
  const roundOpen = useRef(false);
  useEffect(() => {
    roundOpen.current = inRound;
  }, [inRound]);
  // A tap on the widget (Hamid, 2026-11-25): the round opens at once, with the tapped word as the first card.
  // With a round already open, the word is put on top of it.
  const openOn = useCallback(
    (first: string) => {
      const { items: inStore, index } = getRound();
      const open = roundOpen.current && index < inStore.length;
      tapped.startOpening();
      // Before the first round is finished (the onboarding practice) a tap changes nothing: that round has its own
      // screens. A word that is gone (the server's round does not start with it) opens no round either.
      Promise.resolve()
        .then(() => isIntroDone())
        .then((introDone) => (introDone ? api.fetchRound(undefined, first) : null))
        .then(
          (cards) => {
            if (cards?.[0]?.id !== first) return;
            if (open) return putFirst(cards[0]);
            setRound(cards);
            setInRound(true);
          },
          () => {},
        )
        .finally(tapped.doneOpening);
    },
    [setInRound],
  );
  const tappedId = useTapped();
  useEffect(() => {
    const first = tapped.take();
    if (first) openOn(first);
  }, [tappedId, openOn]);
  // A tapped word finished loading and this copy of the tab shows no round (the word was removed, the load failed,
  // or the screen was built again meanwhile): load the tab as usual, so it never stays on "Loading".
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
    const { items: inStore, index } = getRound();
    if (roundOpen.current && index < inStore.length) {
      if (!fromUseIt) void Promise.resolve().then(() => api.fetchRoundItems()).then((round) => addToRound(round.items), () => {});
      return;
    }
    if (fromUseIt) return;
    load();
  }, [load]);
  const onRoundDone = useCallback(() => load(true), [load]);
  const widgetUrl = useWidgetUrl();
  useFocusEffect(onFocus);

  async function start(items: RoundItem[]) {
    setRound(items);
    // The very first round is the onboarding practice (Figma O12): full screen, no tab bar.
    if (await isIntroDone()) setInRound(true);
    else {
      askTutorial(items); // the onboarding practice has its tutorial also when it starts here, not from onboarding
      router.push("/review/round");
    }
  }
  // "Continue": the server gives the next round and it opens. Asked again before that round is finished, the server
  // gives the same round back.
  async function goOn() {
    if (asking.current) return; // a double tap asks once
    asking.current = true;
    setMoreFailed(false);
    try {
      const next = await api.nextRound();
      if (!next.items.length) return load(); // nothing came after all: the screen says what is true now
      setRound(next.items, 'next');
      setInRound(true);
    } catch {
      setMoreFailed(true);
    } finally {
      asking.current = false;
    }
  }
  function closeWidgetCard() {
    setCardClosed(true);
    void Promise.resolve().then(() => api.closeWidgetCard()).catch(() => {}); // not saved: the card shows again next time
  }

  const { round, home, summary, failed } = state;
  const n = round?.items.length ?? 0;
  const today = summary?.today;
  const newCount = home?.newCount ?? 0;
  const dueCount = home?.dueCount ?? 0;
  // The server's word on "Continue": true = there is a next round, false = nothing to go on with now
  // (new words are being prepared), undefined = a server from before round 2.
  const canContinue = home?.canContinue ?? round?.canContinue;
  // Today's first round is done (nothing new, nothing due) and there is a next one.
  const firstRoundDone = canContinue === true && !newCount && !dueCount;
  const nothingToday = !!summary && !today?.words;
  // "All cards done" is on screen: Kai may have something to say about the words (round 2, part 7).
  const allDone = !inRound && !failed && !!round && !n && !nothingToday;
  // Read every time this screen is loaded again (`state`), not only the first time. The server makes the notice just
  // after the round's last swipe is saved, so a read right after a round can come too early: with nothing there,
  // the screen asks again twice while it is still showing.
  useEffect(() => {
    if (!allDone) return;
    let on = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    void loadKaiNotice().then((first) => {
      if (first || !on) return;
      for (const ms of NOTICE_AGAIN_MS) timers.push(setTimeout(() => on && !getKaiNotice() && void loadKaiNotice(), ms));
    });
    return () => {
      on = false;
      timers.forEach(clearTimeout);
    };
  }, [allDone, state]);
  if (inRound) return <RoundScreen inTab onDone={onRoundDone} />;

  const continueButton = <ButtonPrimary label={t('common.continue')} onPress={() => void goOn()} />;
  const loadProblem = moreFailed ? <Text style={[type.caption, styles.failed, styles.center]}>{t('review.home.loadFailed')}</Text> : null;
  // One headline, two numbers: "10 new words + 4 to review". A part that is zero is left out.
  const newWords = t('review.home.new', { count: newCount });
  const toReview = t('review.home.toReview', { count: newCount || dueCount ? dueCount : n });
  const headline = newCount && dueCount ? t('review.home.newAndReview', { newWords, toReview }) : newCount ? newWords : toReview;
  const widgetCard = !!home?.widgetCardOpen && !cardClosed && !installed?.lock && !installed?.home;
  return (
    <View style={[styles.root, { paddingTop: insets.top + space[8] }]}>
      {widgetCard ? (
        // Figma R1b: on top until the widget is set up or the card is closed (the server remembers both).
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
          <Pressable accessibilityRole="button" accessibilityLabel={t('review.widgetCard.button')} onPress={() => router.push('/widget-how-to')} style={({ pressed }) => [styles.widgetButton, pressed && styles.widgetButtonPressed]}>
            <Text style={[type.calloutMedium, styles.white]}>{t('review.widgetCard.button')}</Text>
          </Pressable>
        </View>
      ) : null}
      <View style={styles.middle}>
        {failed ? (
          <LoadError withKai
            message={t('review.home.loadFailed')}
            onRetry={() => {
              setState({ round: null, home: null, summary: null, failed: false });
              load();
            }}
          />
        ) : !round ? (
          <Loading label={t('review.home.loading')} />
        ) : n ? (
          <>
            {/* Kai goes through flashcards (the `reviewing` state of the character spec). */}
            <Kai state="reviewing" size={KAI_SIZE} />
            {/* Figma R1: the two numbers fit on one line, so the headline is one size under a page title. */}
            <Text accessibilityRole="header" style={[type.headline, styles.ink, styles.center, styles.afterKai]}>
              {headline}
            </Text>
            {/* The deck today's new words come from. */}
            {newCount && home?.fromDeckTitle ? (
              <LangText style={[type.callout, styles.muted, styles.center]}>{t('review.home.from', { deck: shownTitle({ title: home.fromDeckTitle, titleTranslation: home.fromDeckTitleTranslation }) })}</LangText>
            ) : null}
            {/* The button sits with the text, not at the bottom of the screen. */}
            {/* After the first round of the day "Continue" takes the place of "Start": it opens the next round. */}
            <View style={styles.start}>{firstRoundDone ? continueButton : <ButtonPrimary label={t('review.home.start')} onPress={() => void start(round.items)} />}</View>
            {loadProblem}
            <Text style={[type.caption, styles.muted, styles.center]}>{t('review.home.nextDeck')}</Text>
          </>
        ) : nothingToday ? (
          <>
            <Kai state="idle" size={KAI_SIZE} />
            <Text accessibilityRole="header" style={[type.title, styles.ink, styles.center, styles.afterKai]}>
              {t('review.home.nothing')}
            </Text>
            <Text style={[type.body, styles.muted, styles.center]}>{t('review.home.nothingLine')}</Text>
            {canContinue ? <View style={styles.start}>{continueButton}</View> : null}
            {loadProblem}
          </>
        ) : (
          <>
            {/* With the widget card on top the page is full: Kai is one size smaller there. With the widget card and
                Kai's line both, there is no room for the big Kai: Kai is in the line. */}
            {widgetCard && notice ? null : <Kai state="allDone" size={widgetCard || notice ? KAI_SMALL : KAI_SIZE} />}
            <Text accessibilityRole="header" style={[type.title, styles.ink, styles.center, styles.afterKai]}>
              {t('review.done.title')}
            </Text>
            <Text style={[type.body, styles.muted, styles.center]}>{t(canContinue ? 'review.done.continueLine' : 'review.done.line')}</Text>
            {today?.words ? (
              <>
                <Text style={[type.callout, styles.muted, styles.center]}>
                  {t('review.done.summary', { words: t('common.words', { count: today.words }), minutes: t('common.minutes', { count: today.minutes }) })}
                </Text>
                <LevelChain stages={today.stages} />
                <View style={styles.counts} accessible accessibilityLabel={t('review.done.counts', { gotIt: today.gotIt, hard: today.hard, tooEasy: today.tooEasy })}>
                  <Count n={today.gotIt} label={t('review.stamp.gotIt')} color={colors.greenText} />
                  <Count n={today.hard} label={t('review.stamp.hard')} color={colors.hard} />
                  <Count n={today.tooEasy} label={t('review.stamp.tooEasy')} color={colors.greenText} />
                </View>
              </>
            ) : null}
            {/* One main button: "Continue" starts the next round. With nothing to go on with (the next deck is still
                being prepared and nothing is left to practice) there is a line and no button. */}
            {canContinue ? <View style={styles.next}>{continueButton}</View> : canContinue === false ? <Text style={[type.callout, styles.muted, styles.center, styles.preparing]}>{t('review.done.preparing')}</Text> : null}
            {loadProblem}
            {notice ? (
              // Kai noticed that the words are too easy or too hard: a tap opens the chat with what Kai says.
              <Pressable accessibilityRole="button" accessibilityLabel={t('review.done.kai')} onPress={() => router.push('/review/kai-notice')} style={({ pressed }) => [styles.kaiLine, pressed && styles.kaiLinePressed]}>
                <View pointerEvents="none" style={styles.kaiFace}>
                  <Kai size={KAI_LINE} />
                </View>
                <Text style={[type.calloutMedium, styles.ink, styles.kaiText]}>{t('review.done.kai')}</Text>
                <Icon name="next" size={16} color={colors.muted} />
              </Pressable>
            ) : null}
          </>
        )}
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
      </View>
    </View>
  );
}

function Count({
  n,
  label,
  color,
}: {
  n: number;
  label: string;
  color: string;
}) {
  return (
    <View style={styles.count}>
      <Text style={[type.bodyStrong, styles.ink]}>{n}</Text>
      <Text style={[type.label, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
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
  start: { alignSelf: "stretch", marginTop: space[24] },
  counts: { flexDirection: "row", gap: space[24], marginTop: space[4] },
  count: { flexDirection: "row", alignItems: "baseline", gap: space[8] },
  widgetCard: { gap: space[12], padding: space[16], borderRadius: radius.card, backgroundColor: colors.greenBg },
  widgetHead: { flexDirection: "row", alignItems: "flex-start", gap: space[12] },
  widgetIcon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  widgetText: { flex: 1, gap: space[4] },
  widgetClose: { width: space[24], height: space[24], alignItems: "center", justifyContent: "center" },
  widgetButton: { height: layout.minTapTarget, alignItems: "center", justifyContent: "center", borderRadius: radius.control, backgroundColor: colors.button },
  widgetButtonPressed: { backgroundColor: colors.buttonPressed },
  next: { alignSelf: "stretch", marginTop: space[16] },
  preparing: { marginTop: space[16] },
  kaiLine: { alignSelf: "stretch", height: 56, flexDirection: "row", alignItems: "center", gap: space[12], paddingLeft: space[8], paddingRight: space[16], borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  kaiLinePressed: { backgroundColor: colors.chip },
  kaiFace: { width: 44, height: 44, borderRadius: radius.pill, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.greenBg },
  kaiText: { flex: 1 },
  ink: { color: colors.text },
  text2: { color: colors.text2 },
  white: { color: colors.white },
  failed: { color: colors.hard },
  muted: { color: colors.muted },
  center: { textAlign: "center" },
  dev: { color: colors.subtle },
});
