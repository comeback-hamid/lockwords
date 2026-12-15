import { useState } from 'react';
import { Keyboard, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { KaiReport } from '@/api/client';
import { api } from '@/auth/boot';
import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { Icon } from '@/components/icon';
import { OptionBox } from '@/components/option-box';
import { useT, type TextKey } from '@/i18n';
import { colors, layout, radius, sheetShadow, space, type } from '@/theme/theme';

// Report a message of Kai without leaving the app. Android only: Google Play asks for it, and Hamid wants it there
// alone (2026-12-15). Two ways in, one sheet: the flag on top of every Kai chat (`KaiHeader`, the last messages; the
// server can hide it, report-flag.ts) and press and hold on one message (`ChatBubble`, always there).
// The report is saved on our server (scripts/reports.ts).
const REASONS: { value: KaiReport['reason']; key: TextKey }[] = [
  { value: 'offensive', key: 'chat.report.offensive' },
  { value: 'sexual', key: 'chat.report.sexual' },
  { value: 'wrong', key: 'chat.report.wrong' },
  { value: 'other', key: 'chat.report.other' },
];

type Message = Omit<KaiReport, 'reason'>;

// What a chat gives its header: its messages, of which only Kai's go into the report.
export type ChatReport = { chat: KaiReport['chat']; messages: readonly { from: string; text?: string; translation?: string | null }[] };
const LAST = 5; // the flag reports Kai's last 5 messages: the learner does not have to pick one
const MAX = 4000; // the server takes no more; the newest letters stay
const joined = (texts: (string | null | undefined)[]) => texts.filter((s) => s?.trim()).join('\n\n').slice(-MAX);

function lastMessages({ chat, messages }: ChatReport): Message {
  const said = messages.filter((m) => m.from === 'kai' && m.text?.trim()).slice(-LAST);
  return { chat, text: joined(said.map((m) => m.text)), translation: joined(said.map((m) => m.translation)) || undefined };
}

// The one small flag in the top bar. The report keeps what was said when it was opened.
export function ReportFlag({ report }: { report: ChatReport }) {
  const t = useT();
  const [open, setOpen] = useState<Message | null>(null);
  const message = lastMessages(report);
  if (!message.text) return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('chat.report.flag')}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(message);
        }}
        style={({ pressed }) => [styles.flag, pressed && styles.pressed]}>
        <Icon name="flag" color={colors.subtle} />
      </Pressable>
      {open ? <ReportSheet title={t('chat.report.titleChat')} message={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

export function ReportSheet({ title, message, onClose }: { title: string; message: Message; onClose(): void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<KaiReport['reason'] | null>(null);
  const [state, setState] = useState<'ask' | 'sending' | 'failed' | 'sent'>('ask');

  const send = async () => {
    if (!reason || state === 'sending') return;
    setState('sending');
    try {
      await api.reportMessage({ ...message, reason });
      setState('sent');
    } catch {
      setState('failed');
    }
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose} statusBarTranslucent>
      <View testID="report-sheet" style={[styles.shade, { paddingBottom: insets.bottom + space[16] }]}>
        <Pressable accessible={false} importantForAccessibility="no" onPress={onClose} style={styles.dim} />
        <View accessibilityViewIsModal style={styles.sheet}>
          <View style={styles.top}>
            <Text accessibilityRole="header" style={[type.heading, styles.title]}>
              {state === 'sent' ? t('chat.report.thanks') : title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} style={styles.close}>
              <Icon name="close" color={colors.text} />
            </Pressable>
          </View>
          {state === 'sent' ? null : (
            <>
              <OptionBox<KaiReport['reason']> options={REASONS.map((r) => ({ value: r.value, label: t(r.key) }))} value={reason} onChange={setReason} />
              {state === 'failed' ? (
                <Text accessibilityLiveRegion="polite" style={[type.callout, styles.failed]}>
                  {t('chat.report.failed')}
                </Text>
              ) : null}
              <ButtonPrimary label={t('chat.report.send')} disabled={!reason || state === 'sending'} onPress={() => void send()} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flag: { width: layout.minTapTarget, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  pressed: { backgroundColor: colors.chip },
  shade: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: layout.sideMargin },
  dim: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.text, opacity: 0.45 },
  sheet: { borderRadius: radius.card, backgroundColor: colors.surface, padding: space[24], gap: space[16], ...sheetShadow },
  top: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  title: { flex: 1, color: colors.text },
  close: { width: layout.minTapTarget, height: layout.minTapTarget, marginRight: -space[12], alignItems: 'center', justifyContent: 'center' },
  failed: { color: colors.hard },
});
