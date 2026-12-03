import { useRouter } from 'expo-router';
import { Fragment, useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Refused } from '@/api/refused';
import { api } from '@/auth/boot';
import { ChatBubble, TypingBubble } from '@/components/chat/chat-bubble';
import { chatMessagesGrow, chatScrollProps, scrollChatToEnd } from '@/components/chat/keyboard';
import { KaiHeader } from '@/components/chat/kai-header';
import { ReplyOptions } from '@/components/chat/reply-options';
import { RiseIn } from '@/components/chat/rise-in';
import { TranslationToggle } from '@/components/chat/translation-toggle';
import { useTranslation } from '@/components/chat/use-translation';
import { LoadError } from '@/components/load-state';
import { useT } from '@/i18n';
import { typingMs } from '@/new-words/chat';
import { PlanChangeCard } from '@/new-words/plan-change-card';
import { clearKaiNotice, getKaiNotice, noticeLabel } from '@/review/kai-notice';
import { NoticeChangedCard } from '@/review/kai-notice-card';
import type { KaiNotice, NoticeLine } from '@/review/types';
import { colors, layout, space } from '@/theme/theme';

type Bubble = { id: number; from: 'kai' | 'user'; text: string; translation?: string };
// asking: the lines are said and the options show. answering: the server has the answer, Kai's last lines come.
type Phase = 'saying' | 'asking' | 'answering' | 'done';

// The Kai chat with Kai's notice (round 2, part 7; docs/v2/round-2.md). It opens from the line on "All cards done" and
// from the round Kai button on the Decks tab while that button has its dot.
// Step 1: Kai says the words feel easy (or hard) and asks; two options; nothing changes. Step 2: Kai changed the plan
// and shows the "What changed" card with "Show my plan".
// The usual chat rules hold, with the chat parts as they are: short bubbles one after the other, bold key words, the
// translation switch, options in one language only. Nothing is typed here.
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
  const [failedKey, setFailedKey] = useState<'yes' | 'no' | null>(null); // an answer that did not go through
  const translation = useTranslation(); // the same switch, and the same saved choice, as every Kai chat
  const startTranslation = translation.start;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const nextId = useRef(0);
  const answering = useRef(false);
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
      if (rest.length === 0) setPhase((now) => (now === 'saying' ? 'asking' : 'done'));
    }, typingMs(next.text));
    return () => clearTimeout(timer);
  }, [coming]);

  // Step 2: the card is on screen, so the learner saw the change. Told once; a call that fails leaves the notice
  // on the server, and Kai says it again next time.
  const step2Shown = notice?.step === 2 && phase !== 'saying';
  const noticeId = notice?.id;
  useEffect(() => {
    if (!step2Shown || !noticeId) return;
    void Promise.resolve()
      .then(() => api.seenKaiNotice(noticeId))
      .then(clearKaiNotice, () => {});
  }, [step2Shown, noticeId]);

  const typing = busy || coming.length > 0;
  const newest = bubbles.at(-1)?.id;
  useEffect(() => {
    scrollChatToEnd(scroll, !typing);
  }, [newest, typing, phase, failedKey]);

  async function answer(key: 'yes' | 'no', label: string) {
    if (!notice || answering.current) return; // a double tap answers once
    answering.current = true;
    const mine: Bubble = { id: nextId.current++, from: 'user', text: label };
    setFailedKey(null);
    setBubbles((all) => [...all, mine]);
    setPhase('answering');
    setBusy(true);
    try {
      const lines = await api.answerKaiNotice(notice.id, key);
      if (!live.current) return;
      clearKaiNotice(); // closed on the server: the line and the dot go away
      setBusy(false);
      if (lines.length) setComing(lines);
      else setPhase('done');
    } catch (e) {
      if (!live.current) return;
      setBusy(false);
      // Answered before (another phone, a tap that did get through): the notice is closed. Nothing more to say.
      if (e instanceof Refused && e.status === 409) {
        clearKaiNotice();
        return setPhase('done');
      }
      // Nothing was saved: take the bubble back and give the options again.
      setBubbles((all) => all.filter((b) => b.id !== mine.id));
      setPhase('asking');
      setFailedKey(key);
    } finally {
      answering.current = false;
    }
  }

  const options = notice?.step === 1 ? (notice.options ?? []) : [];
  const labelOf = (o: (typeof options)[number]) => noticeLabel(o, translation.on);
  const showPlan = t('kai.notice.showPlan');
  // The options on screen: the two answers of step 1, or "Show my plan" under the card of step 2.
  const offered = phase !== 'asking' || typing ? [] : notice?.step === 2 ? [showPlan] : options.map(labelOf);
  function pick(label: string) {
    if (notice?.step === 2) {
      // The chat closes and the Decks tab, which reads the plan again, shows.
      if (router.canGoBack()) router.back();
      return router.navigate('/(tabs)/decks');
    }
    const option = options.find((o) => labelOf(o) === label);
    if (option) void answer(option.key, label);
  }

  const header = (
    <KaiHeader
      pose={load === 'error' ? 'oops' : busy ? 'thinking' : coming.length > 0 ? 'speaking' : 'idle'}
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
    <View style={styles.root}>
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
        {!step2Shown ? null : notice?.planChanged?.state === 'done' ? (
          <PlanChangeCard card={notice.planChanged} />
        ) : notice?.changed?.length ? (
          <NoticeChangedCard lines={translation.on && notice.changedTranslations?.length === notice.changed.length ? notice.changedTranslations : notice.changed} />
        ) : null}
        {typing ? <TypingBubble /> : null}
        {failedKey ? <LoadError message={t('newWords.answerFailed')} onRetry={() => pick(labelOf(options.find((o) => o.key === failedKey)!))} /> : null}
        <ReplyOptions options={offered} onPick={pick} hint={false} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: layout.sideMargin },
  scroll: { flex: 1 },
  messages: { paddingHorizontal: layout.sideMargin, paddingTop: space[16], paddingBottom: space[32], gap: space[8] },
});
