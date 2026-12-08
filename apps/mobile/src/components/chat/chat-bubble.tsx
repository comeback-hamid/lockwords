import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import { useT } from '@/i18n';
import { colors, lift, radius, space, type } from '@/theme/theme';

import { directionStyle } from './direction';
import { KaiText, plainText } from './kai-text';

// Figma Chat bubble. Kai: white, on the left. User: green, on the right. **word** is bold, in the text and in its translation (`KaiText`).
// A Kai bubble can show a translation: a thin line, then the same message in the learner's language in small gray text.
// The text and the translation are each aligned by their own script (Persian to the right, English to the left).
type Props = { from: 'kai' | 'user'; text: string; translation?: string | null; showTranslation?: boolean };
export function ChatBubble({ from, text, translation, showTranslation = false }: Props) {
  const t = useT();
  const plain = plainText(text);
  // A line Kai already says in the learner's own language comes with the same text as its translation: shown once.
  const under = translation ? withoutEmoji(translation) : '';
  const translated = from === 'kai' && showTranslation && under && plainText(under) !== withoutEmoji(plain) ? under : null;
  return (
    <View accessible accessibilityLabel={from === 'kai' ? t('chat.bubble.kai', { text: plain }) : t('chat.bubble.you', { text: plain })} style={[styles.bubble, from === 'kai' ? styles.kai : styles.user]}>
      <KaiText text={text} style={[type.body, styles.text, directionStyle(plain)]} boldStyle={[type.bodyStrong, styles.text]} />
      {translated ? (
        <>
          <View testID="translation-divider" style={styles.divider} />
          <KaiText text={translated} style={[type.caption, styles.translation, directionStyle(translated)]} boldStyle={[type.captionStrong, styles.translation]} />
        </>
      ) : null}
    </View>
  );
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
  // Figma V3 O10: Kai's bubble is paper with a soft shadow and no edge; the learner's is pale green.
  kai: { alignSelf: 'flex-start', backgroundColor: colors.surface, ...lift, shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  user: { alignSelf: 'flex-end', backgroundColor: colors.knowTint, marginVertical: space[8] },
  text: { color: colors.text },
  divider: { height: 1, marginTop: 6, marginBottom: 6, backgroundColor: colors.divider },
  translation: { color: colors.muted },
  dots: { flexDirection: 'row', gap: space[4], paddingVertical: 16 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.muted },
});
