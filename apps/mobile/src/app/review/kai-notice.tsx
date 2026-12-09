import { useRouter } from 'expo-router';
import { Fragment, useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';

import type { KaiMessage, KaiPlanChanged } from '@/api/client';
import { Refused } from '@/api/refused';
import { api } from '@/auth/boot';
import { ChatBubble, TypingBubble } from '@/components/chat/chat-bubble';
import { Composer } from '@/components/chat/composer';
import { avoidKeyboard, chatMessagesGrow, chatScrollProps, scrollChatToEnd, useScrollToEndOnKeyboard } from '@/components/chat/keyboard';
import { KaiHeader } from '@/components/chat/kai-header';
import { ReplyOptions } from '@/components/chat/reply-options';
import { RiseIn } from '@/components/chat/rise-in';
import { TranslationToggle } from '@/components/chat/translation-toggle';
import { useTranslation } from '@/components/chat/use-translation';
import { LoadError } from '@/components/load-state';
import { play, tap } from '@/feel';
import { useT } from '@/i18n';
import { typingMs } from '@/new-words/chat';
import { CHANGE_MISSES, CHANGE_POLL_MS, CHANGE_WAIT_MS } from '@/new-words/plan-change';
import { PlanChangeCard } from '@/new-words/plan-change-card';
import { clearKaiNotice, getKaiNotice, markKaiNoticeRead, noticeLabel } from '@/review/kai-notice';
import { NoticeChangedCard } from '@/review/kai-notice-card';
import type { KaiNotice, NoticeLine, NoticeOption } from '@/review/types';
import { colors, layout, space } from '@/theme/theme';

type Bubble = { id: number; from: 'kai' | 'user'; text: string; translation?: string };
// saying: Kai's lines come one by one. asking: the options show. answering: the server has the answer (or the typed
// text), Kai's next lines come. done: nothing more to answer (the text box stays).
type Phase = 'saying' | 'asking' | 'answering' | 'done';
// A plan change Kai started: after "Yes, change them" (`notice`: then the server's `changed` message tells the end),
// or from typed text in the chat (`chat`: then Kai's turn with `plan_changed` tells it, as in the Kai chat).
type Changing = { id: string; via: 'notice' | 'chat' };
// The "What changed" card under Kai's lines: the Kai chat's own card from its numbers, or the server's lines.
type ChangeCard = { planChanged?: KaiPlanChanged; lines?: string[]; linesTranslated?: string[] };

const asLines = (messages: KaiMessage[]): NoticeLine[] => messages.filter((m) => m.from === 'kai' && m.text).map((m) => ({ text: m.text, ...(m.translation ? { translation: m.translation } : {}) }));

// Kai's message (Figma KM2, KM3; docs/v2/round-4.md, part B). It opens from "Show message" on the empty stack after a
// round card, and from the round Kai button on the Decks tab while that button has its dot.
// Flow 2 (`part`): 'tell' (after 20 words, a sign): Kai only tells, one option "OK 👍". 'ask' (20 words later, the same
// sign): Kai asks, "Yes, change them" · "No, keep them"; a yes starts the plan change and the "What changed" card comes
// when it ends. 'changed': that card. The message is `seen` once each time its lines are shown.
// The learner can also type (or speak) in the text box: the text goes to Kai's plan chat with the message as context, so
// "a bit harder, but only the work words" changes the plan as in the Kai chat. On a question, typing is the answer.
// A server from before round 4 sends no `part`: step 1 asks (answer route), step 2 is the change (seen), as in round 2.
// When the chat closes the Review tab starts the next round.
export default function KaiNoticeScreen() {
  const t = useT();
  const router = useRouter();
  const [load, setLoad] = useState<'loading' | 'error' | 'ready'>('loading');
  const [attempt, setAttempt] = useState(0);
  // Our own copy: the store lets go of the notice when it is answered, and the chat stays on screen.
  const [notice, setNotice] = useState<KaiNotice | null>(null);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [coming, setComing] = useState<NoticeLine[]>([]);
  const [phase, setPhase] = useState<Phase>('saying');
  const [busy, setBusy] = useState(false); // waiting for the server
  const [failed, setFailed] = useState<{ key: NoticeOption['key'] } | { text: string } | null>(null); // did not go through
  const [changing, setChanging] = useState<Changing | null>(null);
  const [card, setCard] = useState<ChangeCard | null>(null);
  const [showPlanOffered, setShowPlanOffered] = useState(false);
  const translation = useTranslation(); // the same switch, and the same saved choice, as every Kai chat
  const startTranslation = translation.start;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToEndOnKeyboard(scroll);
  const nextId = useRef(0);
  const answering = useRef(false);
  const seenSent = useRef(new Set<string>());
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  // Back to where the learner came from. A chat opened by a link has nothing behind it.
  const close = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/decks')), [router]);

  useEffect(() => {
    let on = true;
    void (async () => {
      try {
        // The tab that opened this chat has read the notice already. The chat's settings (the switch) are an extra.
        const [found, chat] = await Promise.all([getKaiNotice() ?? api.fetchKaiNotice(), Promise.resolve().then(() => api.fetchKaiChat()).catch(() => null)]);
        if (!on) return;
        if (!found) return close(); // answered somewhere else meanwhile
        if (chat) startTranslation(chat.translationOn, chat.nativeLanguage);
        setNotice(found);
        setComing(found.lines);
        setLoad('ready');
      } catch {
        if (on) setLoad('error');
      }
    })();
    return () => {
      on = false;
    };
  }, [attempt, startTranslation, close]);

  // One line at a time: typing dots for about a second, then the line (as in every Kai chat).
  useEffect(() => {
    const [next, ...rest] = coming;
    if (!next) return;
    const timer = setTimeout(() => {
      setBubbles((all) => [...all, { id: nextId.current++, from: 'kai', text: next.text, translation: next.translation }]);
      setComing(rest);
      tap('soft'); // batch 0 (G30): each new Kai bubble comes with a gentle tap and a soft pop, as in the Kai tab
      play('pop');
      if (rest.length === 0) setPhase((now) => (now === 'saying' ? 'asking' : 'done'));
    }, typingMs(next.text));
    return () => clearTimeout(timer);
  }, [coming]);

  // The message's lines are on screen: the server hears it was seen, once per message. A step-2 change of round 2 and
  // a 'changed' message of flow 2 are then done; a 'tell' is done too; an 'ask' stays until it is answered.
  const shown = !!notice && phase !== 'saying';
  const isChange = !!notice && (notice.part === 'changed' || (!notice.part && notice.step === 2));
  useEffect(() => {
    // The `changed` message keeps the id of the question it answers: one `seen` per id and part.
    if (!notice) return;
    if (shown) markKaiNoticeRead(notice); // on screen: the Kai tab's dot goes, also for a question not answered yet
    const key = `${notice.id}:${notice.part ?? notice.step}`;
    if (!shown || seenSent.current.has(key)) return;
    if (!notice.part && notice.step === 1) return; // round 2: step 1 is closed by its answer
    seenSent.current.add(key);
    const done = notice.part !== 'ask';
    void Promise.resolve()
      .then(() => api.seenKaiNotice(notice.id))
      .then(() => done && clearKaiNotice(), () => {});
  }, [shown, notice]);
  // The "What changed" card of a change message shows with its lines (or the card a typed change brought).
  const noticeCard: ChangeCard | null =
    !shown || !isChange || !notice ? null : notice.planChanged?.state === 'done' ? { planChanged: notice.planChanged } : notice.changed?.length ? { lines: notice.changed, linesTranslated: notice.changedTranslations } : null;
  const shownCard = card ?? noticeCard;
  const planOffered = showPlanOffered || (shown && isChange && notice?.planChanged?.state !== 'failed');

  // Kai is changing the plan: ask the server how it is doing (every 2 seconds), then let Kai say what changed.
  useEffect(() => {
    if (!changing) return;
    let on = true;
    let misses = 0;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = async () => {
      try {
        if (changing.via === 'notice') {
          const changed = await api.fetchKaiNotice();
          if (!on) return;
          setChanging(null);
          if (changed?.part === 'changed') {
            setNotice(changed);
            setPhase('saying');
            setComing(changed.lines);
          }
          return;
        }
        const result = await api.planChanged(changing.id);
        if (!on) return;
        setChanging(null);
        if (!result.ok) return;
        const done = result.turn.messages.find((m) => m.planChanged?.state === 'done')?.planChanged;
        setComing(asLines(result.turn.messages));
        if (done) {
          setCard({ planChanged: done });
          setShowPlanOffered(true);
        }
      } catch {
        if (on) setChanging(null); // Kai tells it when the chat opens next
      }
    };
    const look = async () => {
      let state: Awaited<ReturnType<typeof api.fetchPlanChange>> | null = null;
      try {
        state = await api.fetchPlanChange(changing.id);
        misses = 0;
      } catch {
        misses++;
      }
      if (!on) return;
      if (state === 'done' || state === 'failed') return void finish();
      if (misses >= CHANGE_MISSES || Date.now() - started > CHANGE_WAIT_MS) return setChanging(null);
      timer = setTimeout(() => void look(), CHANGE_POLL_MS);
    };
    timer = setTimeout(() => void look(), 0);
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [changing]);

  const typing = busy || coming.length > 0 || changing !== null;
  const newest = bubbles.at(-1)?.id;
  useEffect(() => {
    scrollChatToEnd(scroll, !typing);
  }, [newest, typing, phase, failed, shownCard]);

  const say = (text: string): Bubble => {
    const mine: Bubble = { id: nextId.current++, from: 'user', text };
    setFailed(null);
    setBubbles((all) => [...all, mine]);
    return mine;
  };
  const takeBack = (mine: Bubble) => setBubbles((all) => all.filter((b) => b.id !== mine.id));

  async function answer(option: NoticeOption, label: string) {
    if (!notice || answering.current) return; // a double tap answers once
    // "OK 👍" on a tell: nothing to answer (it was seen). The chat closes and the next round starts.
    if (option.key === 'ok') {
      void Promise.resolve()
        .then(() => api.replyKaiNotice(notice.id, 'ok'))
        .catch(() => {});
      clearKaiNotice();
      return close();
    }
    answering.current = true;
    const mine = say(label);
    setPhase('answering');
    setBusy(true);
    try {
      let lines: NoticeLine[];
      let planChange: { id: string } | undefined;
      // The label goes with the answer (build 12): the server keeps this talk in the one Kai chat.
      if (notice.part) ({ lines, planChange } = await api.replyKaiNotice(notice.id, option.key, label));
      else lines = await api.answerKaiNotice(notice.id, option.key, label);
      if (!live.current) return;
      clearKaiNotice(); // closed on the server: the message and the dot go away
      setBusy(false);
      if (lines.length) setComing(lines);
      else setPhase('done');
      if (planChange) setChanging({ id: planChange.id, via: 'notice' });
    } catch (e) {
      if (!live.current) return;
      setBusy(false);
      // Answered before (another phone, a tap that did get through): the message is closed. Nothing more to say.
      if (e instanceof Refused && e.status === 409) {
        clearKaiNotice();
        return setPhase('done');
      }
      // Nothing was saved: take the bubble back and give the options again.
      takeBack(mine);
      setPhase('asking');
      setFailed({ key: option.key });
    } finally {
      answering.current = false;
    }
  }

  // Typed (or spoken) text goes to Kai's plan chat, with the message as context. On a question it is the answer.
  async function send(text: string) {
    if (!notice || answering.current) return;
    answering.current = true;
    const mine = say(text);
    setPhase('answering');
    setBusy(true);
    const result = await api.sendKaiMessage(text, notice.id);
    answering.current = false;
    if (!live.current) return;
    setBusy(false);
    if (!result.ok) {
      takeBack(mine);
      setPhase(options.length && !isChange ? 'asking' : 'done');
      return setFailed({ text });
    }
    if (notice.part === 'ask' || (!notice.part && notice.step === 1)) clearKaiNotice();
    const lines = asLines(result.turn.messages);
    if (lines.length) setComing(lines);
    else setPhase('done');
    const change = result.turn.messages.find((m) => m.planChange?.state === 'working')?.planChange;
    if (change) setChanging({ id: change.id, via: 'chat' });
  }

  const options = notice && !isChange ? (notice.options ?? []) : [];
  const labelOf = (o: NoticeOption) => noticeLabel(o, translation.on);
  const showPlan = t('kai.notice.showPlan');
  // The options on screen: the message's own (OK, or Yes and No), or "Show my plan" under a "What changed" card.
  const offered = typing ? [] : planOffered ? [showPlan] : phase === 'asking' ? options.map(labelOf) : [];
  function pick(label: string) {
    if (planOffered && label === showPlan) {
      // The chat closes and the Decks tab, which reads the plan again, shows.
      if (router.canGoBack()) router.back();
      return router.navigate('/(tabs)/decks');
    }
    const option = options.find((o) => labelOf(o) === label);
    if (option) void answer(option, label);
  }
  function retry() {
    if (!failed) return;
    if ('text' in failed) return void send(failed.text);
    const option = options.find((o) => o.key === failed.key);
    if (option) void answer(option, labelOf(option));
  }

  const header = (
    <KaiHeader
      pose={load === 'error' ? 'oops' : busy || changing ? 'thinking' : coming.length > 0 ? 'speaking' : 'idle'}
      compact
      icon="close"
      onBack={close}
      right={load === 'ready' ? <TranslationToggle code={translation.code} on={translation.on} onToggle={translation.toggle} /> : undefined}
    />
  );
  if (load !== 'ready')
    return (
      <View style={styles.root}>
        {header}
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
      <ScrollView ref={scroll} {...chatScrollProps} style={styles.scroll} contentContainerStyle={[styles.messages, chatMessagesGrow]}>
        {bubbles.map((b) => (
          <Fragment key={b.id}>
            {b.from === 'user' ? (
              <RiseIn>
                <ChatBubble from="user" text={b.text} />
              </RiseIn>
            ) : (
              <ChatBubble from="kai" text={b.text} translation={b.translation ?? null} showTranslation={translation.on} />
            )}
          </Fragment>
        ))}
        {/* The "What changed" card: the Kai chat's own card when the server sends its numbers, else the lines as written
            (in the learner's language while the switch is on). */}
        {!shownCard ? null : shownCard.planChanged?.state === 'done' ? (
          <PlanChangeCard card={shownCard.planChanged} />
        ) : shownCard.lines?.length ? (
          <NoticeChangedCard lines={translation.on && shownCard.linesTranslated?.length === shownCard.lines.length ? shownCard.linesTranslated : shownCard.lines} />
        ) : null}
        {typing ? <TypingBubble /> : null}
        {failed ? <LoadError message={t('newWords.answerFailed')} onRetry={retry} /> : null}
        <ReplyOptions options={offered} onPick={pick} hint={false} />
      </ScrollView>
      <View style={styles.composer}>
        <Composer placeholder={t('kai.composer.placeholder')} onSend={(text) => void send(text)} maxLength={500} canSend={!typing} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: layout.sideMargin },
  scroll: { flex: 1 },
  messages: { paddingHorizontal: layout.sideMargin, paddingTop: space[16], paddingBottom: space[32], gap: space[8] },
  composer: { paddingBottom: space[24] },
});
