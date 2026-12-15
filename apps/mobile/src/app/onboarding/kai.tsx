import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { track } from '@/analytics';
import type { KaiOnboardingTurn, Plan, PlanStatus } from '@/api/client';
import { api } from '@/auth/boot';
import { ButtonPrimary } from '@/components/button';
import { ChatBubble, TypingBubble } from '@/components/chat/chat-bubble';
import { Composer } from '@/components/chat/composer';
import { avoidKeyboard, chatMessagesGrow, chatScrollProps, scrollChatToEnd, useScrollToEndOnKeyboard } from '@/components/chat/keyboard';
import { KaiHeader } from '@/components/chat/kai-header';
import { firstDeck, PlanBox } from '@/components/chat/plan-box';
import { PlanSteps } from '@/components/chat/plan-steps';
import { takeSpokenSend } from '@/components/chat/spoken-send';
import { ReplyOptions } from '@/components/chat/reply-options';
import { RiseIn } from '@/components/chat/rise-in';
import { TranslationToggle } from '@/components/chat/translation-toggle';
import { useKaiTyping } from '@/components/chat/use-kai-typing';
import { useTranslation } from '@/components/chat/use-translation';
import { TextLanguage, translatorFor } from '@/i18n';
import { markOnboardingFinished } from '@/onboarding/finished';
import { translationStartsOn } from '@/onboarding/flow';
import { chatBody, chatTextLanguage, cleanName, nextBuiltIn, optionLabel, planInOneLanguage, PLAN_MISSES, PLAN_POLL_MS, PLAN_WAIT_MS, withBuiltInAnswer, type Answers, type BuiltIn, type Option } from '@/onboarding/kai-questions';
import { askNameVars, isEnglish, kaiStateFor, makeScript, QUIET_MS, SCRIPT_WAIT_MS, type ScriptLine, type ScriptMaps, type Step } from '@/onboarding/kai-script';
import { PlanSheet } from '@/onboarding/plan-sheet';
import { getAnswers } from '@/onboarding/store';
import { startFirstRound } from '@/review/first-round';
import { colors, layout, space } from '@/theme/theme';
import { forgetPreloadedKai } from '@/kai-tab/preload';

type Message = { from: 'kai'; text: string; translation?: string } | { from: 'user'; text: string; tapped?: boolean } | { from: 'steps' } | { from: 'plan' };
const kai = (...lines: ScriptLine[]): Message[] => lines.map((line) => ({ from: 'kai', ...line }));
const me = (text: string, tapped = false): Message => ({ from: 'user', text, tapped });
const typedText = (m: Message) => (m.from === 'kai' ? m.text : null);
const OOPS_MS = 1200; // the spec's `oops` hold
const EMPTY_STEPS: PlanStatus['steps'] = (['pick', 'tailor', 'check', 'level', 'first_deck', 'pictures'] as const).map((key) => ({ key, done: false }));
const PICTURE_POLL_MS = 3000;
const PICTURE_TRIES = 20; // one minute, then the box keeps the quiet empty square
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Kai's fixed lines in another language come from the server. A failed call means English.
const loadScript = (native: string, learning: string): Promise<ScriptMaps | null> =>
  Promise.resolve()
    .then(() => api.fetchKaiScript(native, learning))
    .catch(() => null);
// The same, but never longer than the wait: then English.
const loadScriptInTime = (native: string, learning: string) => Promise.race([loadScript(native, learning), new Promise<null>((resolve) => setTimeout(() => resolve(null), SCRIPT_WAIT_MS))]);

// O10 to O11. Kai speaks the language being learned, with the learner's own language under each line when the
// translation switch is on. A chat that needs another language than English waits here (Kai and the typing dots)
// until Kai's fixed lines are loaded, 8 seconds at most.
export default function KaiScreen() {
  const { learning, speaks } = getAnswers();
  const wait = !!speaks && !!learning && !(isEnglish(speaks) && isEnglish(learning));
  const [maps, setMaps] = useState<ScriptMaps | null | undefined>(wait ? undefined : null); // undefined = still loading
  useEffect(() => {
    if (!wait) return;
    let live = true;
    void loadScriptInTime(speaks.name, learning.name).then((m) => live && setMaps(m));
    return () => {
      live = false;
    };
  }, [wait, speaks, learning]);
  if (maps === undefined) {
    return (
      <View style={styles.root}>
        <KaiHeader pose="greeting" />
        <View style={styles.messages}>
          <TypingBubble />
        </View>
      </View>
    );
  }
  return <KaiChat loaded={maps} />;
}

// Meet Kai (the name), answer Kai's 2 to 4 questions, watch the plan being made, see it, start the first round.
// The learner can tap an option or type anything. From "Making your plan" on there is no text box.
function KaiChat({ loaded }: { loaded: ScriptMaps | null }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { learning, speaks, level, appLanguage } = getAnswers();
  // `resume`: the app was closed while the plan was being made (src/onboarding/resume.ts). The chat starts at
  // "Making your plan": the name and the answers are already on the server.
  const params = useLocalSearchParams<{ resume?: string; name?: string }>();
  const resumed = useRef(params.resume === '1').current;
  // The name signed under the 2-minute promise (O9): Kai greets by name and goes straight to its first question.
  // No signed name (an old install in the middle of onboarding): Kai asks for it, as before.
  const signed = useRef(resumed ? '' : cleanName(getAnswers().name)).current;
  const [step, setStep] = useState<Step>(resumed ? 'making' : signed ? 'questions' : 'name');
  const [script] = useState(() => makeScript(loaded));
  // The switch starts on when the learner kept their own language after the level (b20); with no choice, by the level.
  const translation = useTranslation(speaks ? (speaks.code ?? speaks.name) : null, translationStartsOn({ level, appLanguage }));
  // One line, never two (round 2): the chat's own texts (buttons, the hint under the options, "Making your plan", the
  // plan box and pop-up) are in the learner's language while the switch is on, in the learned language while it is off.
  const textLanguage = chatTextLanguage(translation.on, speaks, learning);
  const t = translatorFor(textLanguage);
  // Kai types every bubble (dots first, one after another); options wait for the last one.
  const { messages, typing, busy, say } = useKaiTyping<Message>(typedText, () =>
    resumed ? [] : signed ? kai(script.line('hi'), script.line('niceToMeet', { name: signed })) : kai(script.line('hi'), script.line('askName', ...askNameVars(learning, speaks, loaded !== null))),
  );
  const [options, setOptions] = useState<Option[]>([]);
  const [waiting, setWaiting] = useState(false); // waiting for the server
  const [composerText, setComposerText] = useState(false);
  const [opened, setOpened] = useState(true);
  const [failed, setFailed] = useState(0); // counts failures; each one plays `oops`
  const [quiet, setQuiet] = useState(false);
  const [steps, setSteps] = useState(EMPTY_STEPS);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [sheet, setSheet] = useState(false);
  const [starting, setStarting] = useState(false);
  const name = useRef(resumed ? (params.name ?? '').slice(0, 40) : signed);
  const turns = useRef<KaiOnboardingTurn[]>([]);
  const answers = useRef<Answers>({}); // what Kai has read so far
  const builtIn = useRef<BuiltIn[]>([]); // Kai's own questions, asked when the server could not
  const pending = useRef<BuiltIn | null>(null); // the built-in question on screen now
  const asking = useRef(false); // a question is being asked of the server
  const makingPlan = useRef(false); // the plan is being made
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(() => {
    if (resumed) void makePlan();
    else if (signed) void ask(); // the promise page saved the name already
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToEndOnKeyboard(scroll);

  // `oops` holds for a moment after a failure, then the chat goes on.
  const [oops, setOops] = useState(false);
  useEffect(() => {
    if (!failed) return;
    const show = setTimeout(() => setOops(true), 0);
    const hide = setTimeout(() => setOops(false), OOPS_MS);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [failed]);

  // The user's turn and nothing happens for 20 s: Kai waits. Any change starts the clock again.
  const canType = step === 'name' || step === 'questions';
  const usersTurn = canType && !busy && !waiting;
  useEffect(() => {
    const reset = setTimeout(() => setQuiet(false), 0);
    if (!usersTurn || composerText) return () => clearTimeout(reset);
    const timer = setTimeout(() => setQuiet(true), QUIET_MS);
    return () => {
      clearTimeout(reset);
      clearTimeout(timer);
    };
  }, [usersTurn, composerText, messages.length, step]);

  const pose = kaiStateFor({ step, opened, typing, waiting, composerText, quiet, failed: oops });

  // Kai's next question, from the server. When the server cannot answer, Kai asks its own built-in questions,
  // so the chat never stops.
  async function ask() {
    if (asking.current) return; // one question at a time: two taps in one frame send one answer
    asking.current = true;
    setOptions([]);
    setWaiting(true);
    try {
      const reply = await api.kaiOnboarding(turns.current);
      if (!live.current) return;
      answers.current = { ...answers.current, ...reply.answers };
      say(...kai(...reply.lines));
      if (reply.done) return void makePlan();
      turns.current = [...turns.current, { from: 'kai', text: reply.lines.map((l) => l.text).join(' ') }];
      setOptions(reply.options ?? []);
    } catch {
      if (!live.current) return;
      const question = nextBuiltIn(turns.current, builtIn.current);
      if (!question) return void makePlan();
      builtIn.current = [...builtIn.current, question];
      pending.current = question;
      const line = script.line(question);
      turns.current = [...turns.current, { from: 'kai', text: line.text }];
      say(...kai(line));
    } finally {
      asking.current = false;
      if (live.current) setWaiting(false);
    }
  }

  // The answers are saved with the profile, then the server makes the plan. The box shows its steps as they finish.
  async function makePlan() {
    if (makingPlan.current) return; // Try again tapped twice
    makingPlan.current = true;
    setStep('making');
    setOptions([]);
    setSteps(EMPTY_STEPS);
    say(...kai(script.line('makingPlan')), { from: 'steps' });
    try {
      // The plan is made from what is saved: an answer that could not be saved only makes it less personal.
      // Resumed after a restart: the answers are on the server already, and the ones in memory are empty.
      if (!resumed)
        await Promise.resolve()
          .then(() => api.saveChat(chatBody(name.current, answers.current)))
          .catch(() => {});
      let status = await api.startPlan();
      const until = Date.now() + PLAN_WAIT_MS;
      let misses = 0;
      while (live.current && status.state === 'making' && Date.now() < until) {
        setSteps(status.steps);
        await sleep(PLAN_POLL_MS);
        try {
          status = await api.fetchPlanStatus();
          misses = 0;
        } catch (e) {
          if (++misses >= PLAN_MISSES) throw e;
        }
      }
      if (!live.current) return;
      if (status.state !== 'ready') throw new Error('the plan was not made');
      setSteps(status.steps);
      const made = await api.fetchPlan();
      if (!live.current) return;
      if (!made) throw new Error('no plan');
      setPlan(made);
      setStep('ready');
      // The plan is on the server: onboarding is done, even if the app is closed before Practice (code review A6).
      // A restart then opens the tabs, and the Review tab starts the first round's tutorial by itself.
      void markOnboardingFinished().catch(() => {});
      forgetPreloadedKai(); // the Kai tab reads the chat again, now with the learner's profile
      say(...kai(name.current ? script.line('planReady', { name: name.current }) : script.line('planReadyNoName')), { from: 'plan' });
    } catch {
      if (!live.current) return;
      // Never a dead end: a kind line and "Try again", which asks the server again (it keeps what it already made).
      setFailed((n) => n + 1);
      setStep('failed');
      say(...kai(script.line('planFailed')));
    } finally {
      makingPlan.current = false;
    }
  }

  // The first deck's picture can come a little after the plan (its drawing is one more call on the server). The plan
  // is read again every few seconds until the picture is there, so the box does not stay on the empty square.
  const pictureMissing = step === 'ready' && !!plan && !firstDeck(plan)?.pictureUrl;
  useEffect(() => {
    if (!pictureMissing) return;
    let tries = 0;
    const timer = setInterval(() => {
      if (++tries > PICTURE_TRIES) return clearInterval(timer);
      api.fetchPlan().then(
        (next) => live.current && next && firstDeck(next)?.pictureUrl && setPlan(next),
        () => {},
      );
    }, PICTURE_POLL_MS);
    return () => clearInterval(timer);
  }, [pictureMissing]);

  // "Let's practice your first deck": onboarding is over. The first round opens full screen with its tutorial;
  // if it cannot be loaded, Review home opens and loads it again.
  async function practice() {
    if (starting) return;
    setStarting(true);
    setSheet(false);
    await markOnboardingFinished();
    forgetPreloadedKai();
    const ok = await startFirstRound();
    router.replace(ok ? '/review/round?tutorial=1' : '/(tabs)/review');
  }

  function gotName(value: string) {
    name.current = cleanName(value);
    setStep('questions');
    say(...kai(script.line('niceToMeet', { name: name.current })));
    // Kai's questions use the name, so it is saved first. The chat goes on even if this fails.
    void Promise.resolve()
      .then(() => api.saveChat({ name: name.current }))
      .catch(() => {})
      .then(() => live.current && ask());
  }

  // An answer to one of Kai's questions, tapped or typed.
  function answerQuestion(text: string) {
    // The question was a built-in one: no model reads its answer, so it is kept here.
    if (pending.current) answers.current = withBuiltInAnswer(answers.current, pending.current, text);
    pending.current = null;
    turns.current = [...turns.current, { from: 'user', text: text.slice(0, 300) }];
    void ask();
  }

  // A tapped option is the answer: it rises into the chat as the user's bubble.
  function pick(label: string) {
    if (asking.current) return; // the options of this question were already answered
    setOpened(false);
    say(me(label, true));
    track('onboarding_kai_answered', { question: 'question', how: 'tap' });
    answerQuestion(label);
  }

  // Typed text. For the name Kai reads it first (a question gets Kai's answer, then the question again).
  async function typed(text: string) {
    setOpened(false);
    setComposerText(false);
    say(me(text));
    track('onboarding_kai_answered', { question: step === 'name' ? 'name' : 'question', how: takeSpokenSend() ? 'voice' : 'typed' });
    if (step !== 'name') return answerQuestion(text);
    setWaiting(true);
    try {
      const reply = await api.kaiReply('name', text, [], 'target');
      if (reply.onScript) gotName(reply.answer);
      else say(...kai(...reply.lines.map((line, i) => ({ text: line, translation: reply.translations?.[i] })), script.line('backName')));
    } catch {
      gotName(text); // Kai cannot read it: the typed text is the name
    } finally {
      setWaiting(false);
    }
  }

  const labels = options.map((o) => optionLabel(o, translation.on));
  const optionsShown = canType && !busy && !waiting && labels.length > 0;
  useEffect(() => {
    scrollChatToEnd(scroll, optionsShown);
  }, [messages, optionsShown, typing, busy, waiting, steps]);

  const lastSteps = messages.findLastIndex((m) => m.from === 'steps');
  const shownPlan = plan ? planInOneLanguage(plan, translation.on) : null;
  const done = steps.filter((s) => s.done).length;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={avoidKeyboard()}>
      <KaiHeader
        pose={pose}
        back={canType}
        report={{ chat: 'onboarding', messages }}
        progress={step === 'making' ? done / steps.length : step === 'ready' ? 1 : undefined}
        right={translation.code ? <TranslationToggle code={translation.code} on={translation.on} onToggle={translation.toggle} /> : undefined}
      />
      <ScrollView ref={scroll} style={styles.scroll} contentContainerStyle={[styles.messages, chatMessagesGrow]} {...chatScrollProps}>
        {messages.map((m, i) =>
          m.from === 'steps' ? (
            // After "Try again" the box is said again: only the newest one shows.
            i === lastSteps ? (
              <TextLanguage key={i} value={textLanguage}>
                <PlanSteps steps={steps} />
              </TextLanguage>
            ) : null
          ) : m.from === 'plan' ? (
            shownPlan ? (
              <TextLanguage key={i} value={textLanguage}>
                <PlanBox plan={shownPlan} dailyMinutes={getAnswers().dailyMinutes} onShowPlan={() => setSheet(true)} />
              </TextLanguage>
            ) : null
          ) : m.from === 'user' && m.tapped ? (
            <RiseIn key={i}>
              <ChatBubble from="user" text={m.text} />
            </RiseIn>
          ) : (
            <ChatBubble key={i} chat="onboarding" from={m.from} text={m.text} translation={m.from === 'kai' ? m.translation : undefined} showTranslation={translation.on} />
          ),
        )}
        {typing ? <TypingBubble /> : null}
        <TextLanguage value={textLanguage}>
          <ReplyOptions options={optionsShown ? labels : []} onPick={pick} />
        </TextLanguage>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space[12]) }]}>
        {canType ? (
          <Composer where="onboarding" placeholder={t('onboarding.kai.answerPlaceholder')} maxLength={200} onSend={(text) => void typed(text)} onTextChange={(text) => setComposerText(text.trim() !== '')} />
        ) : step === 'ready' && !busy ? (
          <View style={styles.button}>
            <ButtonPrimary label={t('onboarding.plan.practice')} disabled={starting} onPress={() => void practice()} />
          </View>
        ) : step === 'failed' && !busy ? (
          <View style={styles.button}>
            <ButtonPrimary label={t('common.tryAgain')} onPress={() => void makePlan()} />
          </View>
        ) : null}
      </View>
      {shownPlan ? (
        <TextLanguage value={textLanguage}>
          <PlanSheet plan={shownPlan} visible={sheet} onClose={() => setSheet(false)} onPractice={() => void practice()} />
        </TextLanguage>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  scroll: { flex: 1 },
  messages: { paddingHorizontal: layout.sideMargin, paddingVertical: space[16], gap: space[8] },
  footer: {},
  button: { paddingHorizontal: layout.sideMargin, paddingTop: space[8] },
});
