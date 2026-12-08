import { Keyboard, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { colors, layout, ochre, radius, space, type } from '@/theme/theme';

// V3 (Hamid, 2026-12-08; docs/product.md 7.0 "Every chat"): at most 3 tap answers in every chat. The learner can always
// type their own.
export const MAX_REPLIES = 3;

// Figma Reply option pills: stacked on the right. They are the last item of the chat's message list (render them
// inside the list, after the last line): they scroll with the chat and are never glued on top of the keyboard.
// In a short chat they sit at the bottom of the list, just above the composer (marginTop: auto).
// `hint: false` is for a chat with no text box (Kai's notice): there is nothing to type into.
// V3 (Figma O10c): the pills are in their own color (butter, a deep ochre edge), not like Kai's bubbles.
export function ReplyOptions({ options, onPick, hint = true }: { options: string[]; onPick(option: string): void; hint?: boolean }) {
  const t = useT();
  if (options.length === 0) return null;
  return (
    <View testID="reply-options" style={styles.group}>
      {options.slice(0, MAX_REPLIES).map((option) => (
        <Pressable key={option} testID="reply-option" accessibilityRole="button" accessibilityLabel={option} onPress={() => {
            Keyboard.dismiss(); // a tapped answer needs no keyboard
            onPick(option);
          }} style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
          <LangText style={[type.calloutMedium, styles.label]}>{option}</LangText>
        </Pressable>
      ))}
      {hint ? <Text style={[type.caption, styles.hint]}>{t('chat.options.hint')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { alignSelf: 'stretch', alignItems: 'flex-end', gap: space[8], marginTop: 'auto', paddingTop: space[8] },
  pill: { height: layout.minTapTarget, justifyContent: 'center', paddingHorizontal: space[16], borderRadius: radius.pill, borderWidth: 1, borderColor: ochre.deep, backgroundColor: ochre.butter },
  pressed: { backgroundColor: ochre.ochre },
  label: { color: colors.text },
  hint: { color: colors.muted },
});
