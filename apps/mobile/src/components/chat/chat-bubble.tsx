import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';

import type { KaiReport } from '@/api/client';
import { useT } from '@/i18n';
import { colors, radius, sheetShadow, space, type } from '@/theme/theme';

import { directionStyle } from './direction';
import { boldParts, KaiText, plainText } from './kai-text';
import { ReportSheet } from './report-message';

// Figma Chat bubble. Kai: white, on the left. User: green, on the right. **word** is bold (`KaiText`).
// One language at a time (Hamid, 2026-12-13, build 23: "people don't read it when there is the translation and the
// original text together"). Switch on: a Kai bubble shows only its translation, in the learner's language. Switch off,
// or no translation, or one that says the same: only Kai's line. The learner's own bubble is always as typed.
// The text is aligned by its own script (Persian to the right, English to the left).
// Android only: press and hold a message of Kai to report it (report-message.tsx). `chat` says in the report which chat
// it was. On iOS and the web the bubble is a plain view.
type Props = { from: 'kai' | 'user'; text: string; translation?: string | null; showTranslation?: boolean; chat?: KaiReport['chat'] };
export function ChatBubble({ from, text, translation, showTranslation = false, chat = 'kai_tab' }: Props) {
  const t = useT();
  const line = bubbleLine(from, text, translation, showTranslation);
  // The bubble's name stays Kai's own line, as before this rule (screen readers, tests and Maestro find a line by it).
  const plain = plainText(text);
  const label = from === 'kai' ? t('chat.bubble.kai', { text: plain }) : t('chat.bubble.you', { text: plain });
  // Shown in the screen recording (Hamid, 2026-12-14: hide nothing).
  const words = <KaiText text={line} style={[type.bodyLarge, styles.text, directionStyle(plainText(line))]} boldStyle={[type.bodyLargeStrong, styles.text]} />;
  if (from === 'kai' && Platform.OS === 'android') {
    return (
      <HoldToReport label={label} message={{ chat, text, translation }}>
        {words}
      </HoldToReport>
    );
  }
  return (
    <View accessible accessibilityLabel={label} style={[styles.bubble, from === 'kai' ? styles.kai : styles.user]}>
      {words}
    </View>
  );
}

// Android: Kai's bubble looks the same, and press and hold opens the report sheet. A screen reader gets it as an action.
function HoldToReport({ label, message, children }: { label: string; message: Omit<KaiReport, 'reason'>; children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const report = () => {
    Keyboard.dismiss();
    setOpen(true);
  };
  return (
    <>
      <Pressable
        accessible
        accessibilityLabel={label}
        accessibilityActions={[{ name: 'longpress', label: t('chat.report.button') }]}
        onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'longpress' ? report() : undefined)}
        onLongPress={report}
        style={[styles.bubble, styles.kai]}>
        {children}
      </Pressable>
      {open ? <ReportSheet title={t('chat.report.title')} message={message} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

// The one line a bubble shows. With the translation: the word Kai teaches stays in the learned language inside it (the
// server asks for that and checks it), and is bold there as it is in Kai's line.
export function bubbleLine(from: 'kai' | 'user', text: string, translation: string | null | undefined, showTranslation: boolean): string {
  if (from !== 'kai' || !showTranslation || !translation?.trim()) return text;
  if (plainText(withoutEmoji(translation)) === withoutEmoji(plainText(text))) return text; // said in the learner's own language
  return translation.includes('**') ? translation : boldLike(translation, text);
}

// Marks in `translation` the words that are bold in `text` and appear in it as they are (the taught word).
function boldLike(translation: string, text: string): string {
  let out = translation;
  boldParts(text).forEach((part, i) => {
    const word = part.trim();
    if (i % 2 === 0 || word.length < 2) return;
    const at = out.toLocaleLowerCase().indexOf(word.toLocaleLowerCase());
    if (at < 0) return;
    out = `${out.slice(0, at)}**${out.slice(at, at + word.length)}**${out.slice(at + word.length)}`;
  });
  return out;
}

// Batch 0 (2026-12-08): the translation line under a bubble shows the words only. The emojis are already on the line
// above, and twice looked like a mistake.
export const withoutEmoji = (text: string) =>
  text
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([.,!?;:])/g, '$1')
    .trim();

// Kai is typing: a Kai bubble with three gray dots that rise in turn. Reduce Motion: still dots.
const DOT_MS = 300; // up, then down
const DOT_STAGGER_MS = 150;

export function TypingBubble() {
  const t = useT();
  const [lift] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));
  useEffect(() => {
    let loops: Animated.CompositeAnimation[] = [];
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (still) => {
        if (!live || still) return;
        loops = lift.map((v, i) =>
          Animated.loop(
            Animated.sequence([
              Animated.delay(i * DOT_STAGGER_MS),
              Animated.timing(v, { toValue: 1, duration: DOT_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }),
              Animated.timing(v, { toValue: 0, duration: DOT_MS, easing: Easing.in(Easing.quad), useNativeDriver: true }),
              Animated.delay((2 - i) * DOT_STAGGER_MS),
            ]),
          ),
        );
        loops.forEach((l) => l.start());
      },
      () => {},
    );
    return () => {
      live = false;
      loops.forEach((l) => l.stop());
    };
  }, [lift]);
  return (
    <View accessible accessibilityLabel={t('chat.typing')} style={[styles.bubble, styles.kai, styles.dots]}>
      {lift.map((v, i) => (
        <Animated.View
          key={i}
          style={[styles.dot, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }] }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '85%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.control },
  // Figma V3 Chat / Kai: paper with the sheet shadow, no edge, a small corner at the top left; the translation
  // under the text, with a thin line between the two (build 12, item 86). The learner's bubble is pale green.
  kai: { alignSelf: 'flex-start', gap: space[4], paddingVertical: space[12], borderRadius: 18, borderTopLeftRadius: 6, backgroundColor: colors.surface, ...sheetShadow },
  user: { alignSelf: 'flex-end', backgroundColor: colors.knowTint, marginVertical: space[8] },
  text: { color: colors.text },
  dots: { flexDirection: 'row', gap: space[4], paddingVertical: 16 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.muted },
});
