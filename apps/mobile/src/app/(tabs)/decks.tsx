import { keepPlan, keptPlan, loadKeptPlan } from '@/decks/plan-cache';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { track } from '@/analytics';
import type { Plan, PlanDeck, PlanStatus } from '@/api/client';
import { api } from '@/auth/boot';
import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { LoadError, Waiting } from '@/components/load-state';
import { takeEditHint } from '@/decks/edit-hint';
import { EditList } from '@/decks/edit-list';
import { canMove, moved, orderIds } from '@/decks/order';
import { deckPictureParams } from '@/decks/picture-params';
import { REFRESH_FOR_MS, REFRESH_MS } from '@/decks/refresh';
import { PlanBand, PlanStrip, PlanView, preloadDeckPictures } from '@/decks/plan-view';
import { PRACTICE_GAP, PracticeButton, practiceRoom } from '@/decks/practice-button';
import { tap } from '@/feel';
import { startKaiDeck } from '@/kai-tab/start';
import { useT } from '@/i18n';
import { loadKaiNotice } from '@/review/kai-notice';
import { Kai } from '@/kai/kai';
import { confirmAction } from '@/platform/dialog';
import { usePracticeWait } from '@/practice/session';
import { PLAN_WAIT_MS } from '@/onboarding/kai-questions';
import { colors, decksLook, layout, space, type } from '@/theme/theme';

const POLL_MS = 1000; // how often a plan that is being made is asked for

// Decks (Figma D1, D1c, D2): the learner's plan. V3: the plan band (goal line, bar, garden) shrinks to a small bar on
// scroll; "Add your own deck" opens Kai; "N decks · Edit"; one card per deck. Edit mode: drag a row to move it, pull
// it left to delete it.
export default function DecksScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // undefined = not loaded yet; null = the server has no plan for this learner.
  // Build 12 (item 105): it starts from the plan read ahead (`plan-cache.ts`), so the tab opens with no loading line,
  // and every plan it reads or changes is kept for the next time.
  const [plan, setPlan] = useState<Plan | null | undefined>(() => keptPlan());
  useEffect(() => {
    if (plan !== undefined) keepPlan(plan);
  }, [plan]);
  // Tab loading fix (2026-12-14): a new start of the app with nothing read yet draws the plan kept on the phone.
  useEffect(() => {
    if (keptPlan() !== undefined) return;
    void loadKeptPlan().then(() => {
      const kept = keptPlan();
      if (live.current && kept) setPlan((now) => (now === undefined ? kept : now));
    });
  }, []);
  const [failed, setFailed] = useState(false);
  const [making, setMaking] = useState<'no' | 'yes' | 'failed'>('no');
  const [editing, setEditing] = useState(false);
  const [hintId, setHintId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const [reads, setReads] = useState(0);
  const waiting = useRef(false); // a plan is being made and this screen waits for it
  const load = useCallback(async () => {
    try {
      const next = await api.fetchPlan();
      if (!live.current) return;
      if (next) preloadDeckPictures(next.decks); // the rows below the screen too, so none waits for its picture
      setPlan(next);
      setFailed(false);
      setReads((n) => n + 1); // a new read, even when the plan did not change: the refresh below counts on it
      // Batch 0: no plan yet may mean the server is still making it (a new account whose onboarding stopped waiting).
      // Then this screen waits for it too, instead of offering to make another one.
      if (next === null && !waiting.current) {
        const status = await Promise.resolve()
          .then(() => api.fetchPlanStatus())
          .catch(() => null); // only a check: a failed one leaves the Make my plan button
        if (live.current && status?.state === 'making') void makePlan(false);
      }
    } catch {
      if (live.current) setFailed(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- makePlan only uses refs, setters and load itself
  }, []);
  // Every time the tab shows: decks get prepared in the background, and a round moves the level squares.
  const busy = useRef(false); // an order or a delete is being saved: its answer is the newest plan
  const [focused, setFocused] = useState(false);
  usePracticeWait(focused && !plan && (plan === undefined || failed)); // the list loads: not the learner's time
  const refreshUntil = useRef(0);
  useFocusEffect(
    useCallback(() => {
      track('plan_tab_opened', { decks: keptPlan()?.decks.length ?? null });
      if (!busy.current) void load();
      void loadKaiNotice(); // Kai may have something to say (the words look too easy or too hard): the dot on the Kai tab
      refreshUntil.current = Date.now() + REFRESH_FOR_MS;
      setFocused(true);
      return () => setFocused(false);
    }, [load]),
  );
  // Batch 0 (2026-12-08): a deck the server is making (its cards, then its picture) stayed as it was until the tab
  // showed again. While one is being made and the tab is on screen, read the plan again every few seconds.
  const deckInWork = !!plan?.decks.some((d) => d.state === 'preparing');
  useEffect(() => {
    if (!focused || !deckInWork || editing || Date.now() >= refreshUntil.current) return;
    const timer = setTimeout(() => {
      if (!busy.current) void load();
    }, REFRESH_MS);
    return () => clearTimeout(timer);
  }, [reads, focused, deckInWork, editing, load]);

  // A learner from before V2 has no plan: one tap makes it. The server says when it is ready.
  // `start` false: the server is already making it, so only wait.
  async function makePlan(start = true) {
    setMaking('yes');
    waiting.current = true;
    try {
      let status: PlanStatus = start ? await api.startPlan() : { state: 'making', steps: [] }; // false: the server said making
      // Not for ever: a plan job that died leaves "making" on the server. After the wait the learner sees Try again.
      const until = Date.now() + PLAN_WAIT_MS;
      while (status.state === 'making' && live.current && Date.now() < until) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        status = await api.fetchPlanStatus();
      }
      if (!live.current) return;
      if (status.state !== 'ready') return setMaking('failed');
      await load();
      setMaking('no');
    } catch {
      if (live.current) setMaking('failed');
    } finally {
      waiting.current = false;
    }
  }

  async function openEdit() {
    setProblem(null);
    setEditing(true);
    // The first time only: one row that can be deleted slides left and back.
    if (plan && (await takeEditHint()) && live.current) setHintId((plan.decks.find(canMove) ?? plan.decks[0])?.id ?? null);
  }
  function closeEdit() {
    setEditing(false);
    setHintId(null);
  }

  // The list changes at once; the server's answer is the truth. A refused change puts the old plan back.
  async function change(next: Plan, save: () => Promise<Plan>, failedText: string) {
    const before = plan;
    setProblem(null);
    setHintId(null);
    setPlan(next);
    busy.current = true;
    try {
      const saved = await save();
      if (live.current) setPlan(saved);
    } catch {
      if (!live.current) return;
      setPlan(before);
      setProblem(failedText);
    } finally {
      busy.current = false;
    }
  }
  function move(from: number, to: number) {
    if (!plan || from === to) return;
    const decks = moved(plan.decks, from, to);
    void change({ ...plan, decks }, () => api.savePlanOrder(orderIds(decks)), t('decks.edit.moveFailed'));
  }
  function remove(deck: PlanDeck) {
    if (!plan) return;
    const message = deck.wordCount ? t('deck.remove.message', { count: deck.wordCount }) : t('deck.remove.messageEmpty');
    confirmAction(t('deck.remove.title'), message, t('deck.remove.yes'), () => {
      const decks = plan.decks.filter((d) => d.id !== deck.id);
      void change({ ...plan, decks, deckCount: decks.length }, () => api.removePlanDeck(deck.id), t('deck.page.removeDeckFailed'));
    });
  }

  if (!plan)
    return (
      <View style={[styles.root, styles.center, { paddingTop: insets.top, paddingBottom: layout.tabBarClearance }]}>
        {failed ? (
          <LoadError withKai message={t('decks.loadFailed')} onRetry={() => (setFailed(false), void load())} />
        ) : plan === undefined ? (
          <Waiting label={t('decks.loading')} />
        ) : (
          <View style={styles.empty}>
            <View style={styles.center}>
              <Kai state={making === 'yes' ? 'making' : making === 'failed' ? 'oops' : 'idle'} size={150} />
            </View>
            <Text accessibilityRole="header" style={[type.headline, styles.ink, styles.centerText]}>
              {making === 'yes' ? t('decks.empty.making') : t('decks.empty.title')}
            </Text>
            <Text style={[type.callout, styles.muted, styles.centerText]}>{making === 'failed' ? t('decks.empty.failed') : t('decks.empty.line')}</Text>
            <ButtonPrimary label={t('decks.empty.make')} onPress={() => void makePlan()} disabled={making === 'yes'} />
          </View>
        )}
      </View>
    );

  const bottomSpace = layout.tabBarClearance + space[24];
  // b20: the floating Practice button sits above the iOS tab bar; the rows keep room to scroll above it. Not in Edit.
  const practiceBottom = layout.tabBarClearance + PRACTICE_GAP;
  const note = problem ? (
    <Text accessibilityRole="alert" style={[type.callout, styles.problem]}>
      {problem}
    </Text>
  ) : null;
  if (editing)
    return (
      <View style={styles.plan}>
        <PlanBand plan={plan} topInset={insets.top} />
        <View style={styles.editHead}>
          <PlanStrip editing label={t('decks.strip.editHint')} action={t('decks.strip.done')} onAction={closeEdit} />
        </View>
        {note}
        <EditList decks={plan.decks} bottomSpace={bottomSpace} hintId={hintId} onMove={move} onDelete={remove} />
      </View>
    );
  return (
    <View style={styles.plan}>
      <PlanView
        plan={plan}
        topInset={insets.top}
        bottomSpace={practiceRoom(practiceBottom)}
        shrink
        onEdit={plan.decks.length ? () => void openEdit() : undefined}
        onNewDeck={() => {
          tap('light');
          track('plan_add_deck_tapped');
          startKaiDeck();
          router.navigate('/kai');
        }}
        onOpenDeck={(deck) => {
          track('plan_deck_tapped', { deck_id: deck.id, position: deck.position, kind: deck.kind, state: deck.state, started: deck.started });
          router.push({ pathname: '/deck/[id]', params: { id: deck.id, place: String(deck.position + 1), of: String(plan.decks.length), ...deckPictureParams(deck) } });
        }}
      />
      <PracticeButton from="plan" bottom={practiceBottom} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: layout.sideMargin },
  plan: { flex: 1, backgroundColor: colors.canvas },
  editHead: { paddingHorizontal: decksLook.listSide, paddingVertical: space[16] },
  center: { alignItems: 'center', justifyContent: 'center' },
  empty: { alignSelf: 'stretch', alignItems: 'stretch', gap: space[12] },
  centerText: { textAlign: 'center' },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  problem: { color: colors.hard, paddingHorizontal: layout.sideMargin, paddingVertical: space[8], backgroundColor: colors.canvas },
});
