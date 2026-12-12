import { useCallback, useRef, useState } from 'react';

import type { KaiChoice } from '@/api/client';
import { Refused } from '@/api/refused';
import { api } from '@/auth/boot';
import { useT } from '@/i18n';
import type { Line } from '@/new-words/chat';
import { clearKaiNotice, getKaiNotice, markKaiNoticeRead } from '@/review/kai-notice';
import type { KaiNotice, NoticeLine, NoticeOption } from '@/review/types';

// Kai's lines that wait behind the typing dots, as the Kai tab queues them (`Coming` in src/app/(tabs)/kai.tsx).
export type NoticeComing = { lines: Line[]; options: KaiChoice[]; action: 'review' | null; changeId?: string; after?: () => void };
// What the talk needs from the chat it happens in.
type Chat = {
  isQuiet(): boolean; // false while Kai is busy: nothing new starts
  setQuiet(quiet: boolean): void;
  line(from: Line['from'], text: string, translation?: string | null): Line; // one of the app's own lines
  say(coming: NoticeComing): void; // Kai types, then says the lines; then the options show
  add(line: Line): void; // the learner's bubble, at once
  remove(id: string): void;
  setOptions(options: KaiChoice[]): void;
  setBusy(busy: boolean): void;
  setFailed(text: string | null): void; // "That did not work" with Try again
  fail(): void; // Kai's oops face
  goReview(): void;
};

const choice = (o: { text: string; translation?: string }): KaiChoice => ({ text: o.text, translation: o.translation ?? null, action: null });
// An option that is an answer of the message route (not b20's "Change my plan", which is text for Kai's chat).
type Answer = NoticeOption & { key: 'ok' | 'yes' | 'no' };
const isAnswer = (o: NoticeOption): o is Answer => o.key !== 'plan';
const isChange = (n: KaiNotice) => n.part === 'changed' || (!n.part && n.step === 2);

// Kai's message after a round (docs/product.md 7.6; docs/v2/contract.md 12b), said in the Kai tab's chat. Build 18
// (Hamid, 2026-12-09, item 114): it was a page of its own (/review/kai-notice); now the Review tab sends the learner to
// the Kai tab, so they learn that Kai lives there.
// 'tell': Kai tells, one option; a tap on it is the answer and the learner goes back to Review. 'ask': Kai asks, yes or
// no; the answer goes to the server with its label and Kai's reply comes in the chat. A yes may start a plan change:
// the chat waits for it, then the 'changed' message comes with the "What changed" card and "Show my plan". Typed text
// is an answer too: it goes to Kai's chat with the message (`noticeId`). A message from before round 4 has no `part`:
// step 1 asks (the old answer route), step 2 is the change.
export function useNoticeTalk(chat: Chat) {
  const t = useT();
  // The message this talk is about, from its first line until it is answered. Our own copy: the store lets go of the
  // message when the server has closed it, and the talk stays on screen.
  const now = useRef<KaiNotice | null>(null);
  const [on, setOn] = useState(false); // the same, for the screen: the line on top of the tab hides
  const sent = useRef(false); // the Review tab sent the learner here: the talk ends with a way back
  const seenSent = useRef(new Set<string>());
  const failed = useRef<{ option: Answer; label: string } | null>(null); // the answer that did not go through
  const change = useRef<string | null>(null); // the plan change a yes started
  const backText = t('kai.tab.backToReview');

  const end = useCallback(() => {
    now.current = null;
    setOn(false);
  }, []);
  const lineOf = (l: NoticeLine) => chat.line('kai', l.text, l.translation ?? null);
  const back = (): KaiChoice[] => (sent.current ? [{ text: backText, translation: null, action: null }] : []);

  // The message's lines are on screen: it is read (the Kai tab's dot goes), and the server hears it was seen, once per
  // message and part. A tell and a change are then done on the server; a question stays until it is answered.
  const shown = (notice: KaiNotice) => {
    markKaiNoticeRead(notice);
    if (isChange(notice)) end();
    const key = `${notice.id}:${notice.part ?? notice.step}`;
    if (seenSent.current.has(key)) return;
    if (!notice.part && notice.step === 1) return; // round 2: step 1 is closed by its answer
    seenSent.current.add(key);
    const done = notice.part !== 'ask';
    void Promise.resolve()
      .then(() => api.seenKaiNotice(notice.id))
      .then(
        () => done && clearKaiNotice(),
        () => {},
      );
  };
  const comingOf = (notice: KaiNotice): NoticeComing => {
    const lines = notice.lines.map(lineOf);
    if (!isChange(notice)) return { lines, options: (notice.options ?? []).map(choice), action: null, after: () => shown(notice) };
    // The change: the "What changed" card under Kai's last line. A server that only sends the card's lines: as lines.
    const card = notice.planChanged;
    if (card?.state === 'done' && lines.length) lines[lines.length - 1] = { ...lines.at(-1)!, planChanged: card };
    else if (!card) lines.push(...(notice.changed ?? []).map((text, i) => chat.line('kai', text, notice.changedTranslations?.[i] ?? null)));
    const plan: KaiChoice[] = card?.state === 'failed' ? [] : [{ text: t('kai.notice.showPlan'), translation: null, action: 'show_plan' }];
    return { lines, options: [...plan, ...back()], action: null, after: () => shown(notice) };
  };

  // Kai says the waiting message. `bySend`: the Review tab sent the learner here. False = nothing to say (no message,
  // or Kai is busy).
  function show(bySend: boolean): boolean {
    const notice = getKaiNotice();
    if (!notice || !notice.lines.length) return false;
    if (now.current?.id === notice.id && now.current.part === notice.part) return true; // it is in the chat already
    if (!chat.isQuiet()) return false;
    chat.setQuiet(false);
    now.current = notice;
    sent.current = bySend;
    failed.current = null;
    setOn(true);
    chat.setOptions([]);
    chat.say(comingOf(notice));
    return true;
  }

  async function answer(option: Answer, label: string) {
    const notice = now.current;
    if (!notice || !chat.isQuiet()) return; // a double tap answers once
    chat.setQuiet(false);
    failed.current = null;
    const mine = chat.line('user', label);
    chat.add(mine);
    chat.setOptions([]);
    chat.setFailed(null);
    // The one answer of a tell: nothing to wait for (it was seen). Back to Review, where the next round starts.
    if (option.key === 'ok') {
      void Promise.resolve()
        .then(() => api.replyKaiNotice(notice.id, 'ok', label))
        .catch(() => {});
      clearKaiNotice();
      end();
      if (sent.current) return chat.say({ lines: [], options: [], action: 'review' });
      chat.setQuiet(true);
      return;
    }
    chat.setBusy(true);
    try {
      // The label goes with the answer (build 12): the server keeps this talk in the one Kai chat.
      const reply = notice.part ? await api.replyKaiNotice(notice.id, option.key, label) : { lines: await api.answerKaiNotice(notice.id, option.key, label), planChange: undefined };
      clearKaiNotice(); // closed on the server: the line on top and the dot go away
      end();
      chat.setBusy(false);
      const changeId = reply.planChange?.id;
      if (changeId) change.current = changeId;
      // After a yes that changes the plan, the way back comes with the "What changed" card.
      chat.say({ lines: reply.lines.map(lineOf), options: changeId ? [] : back(), action: null, changeId });
    } catch (e) {
      chat.setBusy(false);
      chat.setQuiet(true);
      // Answered before (another phone, a tap that did get through): the message is closed. Nothing more to say.
      if (e instanceof Refused && e.status === 409) {
        clearKaiNotice();
        return end();
      }
      // Nothing was saved: take the bubble back and give the options again.
      chat.remove(mine.id);
      chat.setOptions((notice.options ?? []).map(choice));
      failed.current = { option, label };
      chat.setFailed(label);
      chat.fail();
    }
  }

  return {
    on,
    show,
    // Another talk starts in the chat (a deck, a card's word): a message not answered yet waits on top of the tab again.
    leave: end,
    // The id that goes with typed text while the talk is open: the text is told to Kai with the message.
    id: () => now.current?.id ?? null,
    // That text was saved. On a question it was the answer: the message is closed.
    typed() {
      const notice = now.current;
      if (!notice) return;
      // A question, and the first-round message about right (its "Change my plan"), are closed by the text.
      if (notice.part === 'ask' || notice.kind === 'fit' || (!notice.part && notice.step === 1)) clearKaiNotice();
      end();
    },
    // A tapped option, as the learner saw it (`label`). True = it was one of the message's own, or "Back to Review".
    pick(picked: KaiChoice, label: string): boolean {
      const option = now.current?.options?.find((o) => o.text === picked.text);
      // b20: "Change my plan" is the learner's text to Kai, with the message (the chat sends it with `id()`).
      if (option && !isAnswer(option)) return false;
      if (option) {
        void answer(option, label);
        return true;
      }
      if (!sent.current || picked.text !== backText) return false;
      sent.current = false;
      chat.goReview();
      return true;
    },
    // "Try again" after an answer that did not go through. True = it was sent again.
    retry(label: string): boolean {
      const was = failed.current;
      if (!was || was.label !== label) return false;
      void answer(was.option, label);
      return true;
    },
    // A plan change ended. undefined = not one a message started. Else what Kai says now: the 'changed' message with
    // its card (null = none came: Kai tells it when the chat opens next).
    async changeEnded(id: string): Promise<NoticeComing | null | undefined> {
      if (change.current !== id) return undefined;
      change.current = null;
      const changed = await Promise.resolve()
        .then(() => api.fetchKaiNotice())
        .catch(() => null);
      if (changed?.part !== 'changed') return null;
      now.current = changed;
      return comingOf(changed);
    },
  };
}
