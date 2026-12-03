import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Plan, PlanDeck } from '@/api/client';
import { api } from '@/auth/boot';
import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { LoadError, Loading } from '@/components/load-state';
import { takeEditHint } from '@/decks/edit-hint';
import { EditList } from '@/decks/edit-list';
import { KaiButton } from '@/decks/kai-button';
import { canMove, moved, orderIds } from '@/decks/order';
import { PlanBand, PlanStrip, PlanView } from '@/decks/plan-view';
import { useT } from '@/i18n';
import { loadKaiNotice, useKaiNotice } from '@/review/kai-notice';
import { Kai } from '@/kai/kai';
import { confirmAction } from '@/platform/dialog';
import { PLAN_WAIT_MS } from '@/onboarding/kai-questions';
import { colors, layout, space, type } from '@/theme/theme';

const POLL_MS = 1000; // how often a plan that is being made is asked for
const KAI_GAP = space[8]; // the Kai button above the tab bar

// Decks (Figma D1, D2): the learner's plan. The green band, the gray strip with Edit, one row per deck, and the round
// Kai button. Edit mode: drag a row to move it, pull it left to delete it.
export default function DecksScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // undefined = not loaded yet; null = the server has no plan for this learner.
  const [plan, setPlan] = useState<Plan | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [making, setMaking] = useState<'no' | 'yes' | 'failed'>('no');
  const [editing, setEditing] = useState(false);
  const [hintId, setHintId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const notice = useKaiNotice();
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await api.fetchPlan();
      if (!live.current) return;
      setPlan(next);
      setFailed(false);
    } catch {
      if (live.current) setFailed(true);
    }
  }, []);
  // Every time the tab shows: decks get prepared in the background, and a round moves the level squares.
  const busy = useRef(false); // an order or a delete is being saved: its answer is the newest plan
  useFocusEffect(
    useCallback(() => {
      if (!busy.current) void load();
      void loadKaiNotice(); // Kai may have something to say (the words look too easy or too hard): the dot on its button
    }, [load]),
  );

  // A learner from before V2 has no plan: one tap makes it. The server says when it is ready.
  async function makePlan() {
    setMaking('yes');
    try {
      let status = await api.startPlan();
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
          <Loading label={t('decks.loading')} />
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
  const note = problem ? (
    <Text accessibilityRole="alert" style={[type.callout, styles.problem]}>
      {problem}
    </Text>
  ) : null;
  if (editing)
    return (
      <View style={styles.plan}>
        <PlanBand plan={plan} topInset={insets.top} />
        <PlanStrip label={t('decks.strip.editHint')} action={t('decks.strip.done')} onAction={closeEdit} />
        {note}
        <EditList decks={plan.decks} bottomSpace={bottomSpace} hintId={hintId} onMove={move} onDelete={remove} />
      </View>
    );
  return (
    <View style={styles.plan}>
      <PlanView
        plan={plan}
        topInset={insets.top}
        bottomSpace={bottomSpace + 72}
        onEdit={plan.decks.length ? () => void openEdit() : undefined}
        onOpenDeck={(deck) => router.push({ pathname: '/deck/[id]', params: { id: deck.id, place: String(deck.position + 1), of: String(plan.decks.length) } })}
      />
      {/* With a notice the button has a dot and opens the chat with that notice; without one, the usual Kai chat. */}
      <KaiButton bottom={layout.tabBarClearance + KAI_GAP} dot={notice !== null} onPress={() => router.push(notice ? '/review/kai-notice' : '/kai')} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: layout.sideMargin },
  plan: { flex: 1, backgroundColor: colors.surface },
  center: { alignItems: 'center', justifyContent: 'center' },
  empty: { alignSelf: 'stretch', alignItems: 'stretch', gap: space[12] },
  centerText: { textAlign: 'center' },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  problem: { color: colors.hard, paddingHorizontal: layout.sideMargin, paddingVertical: space[8], backgroundColor: colors.canvas },
});
